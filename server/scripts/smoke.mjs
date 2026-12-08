// End-to-end smoke test against a RUNNING server (docker compose up, or npm run dev:server).
//   npm run smoke            (from repo root)   or   API=http://localhost:4000/api/v1 node scripts/smoke.mjs
// Needs: seeded data (npm run seed), OTP_DEV_ECHO=true, and no Razorpay keys (test mode).
import assert from 'node:assert/strict';

const BASE = process.env.API || 'http://localhost:4000/api/v1';
const ADMIN_PHONE = process.env.ADMIN_PHONE || '+919999999999';

async function call(method, path, token, body, { allowFail = false } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (allowFail) return { status: res.status, json };
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json?.error?.message || ''}`);
  return json.data;
}

async function login(phone, name, role) {
  const { devOtp } = await call('POST', '/auth/request-otp', null, { phone });
  assert.ok(devOtp, 'OTP_DEV_ECHO must be true to run the smoke test');
  const { accessToken, user } = await call('POST', '/auth/verify-otp', null, { phone, otp: devOtp, name, role });
  return { token: accessToken, user };
}

async function submitKyc(token) {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const fd = new FormData();
  fd.append('docType', 'pan'); fd.append('fullName', 'Smoke Host'); fd.append('idLast4', '1234');
  fd.append('document', new Blob([png], { type: 'image/png' }), 'id.png');
  const res = await fetch(`${BASE}/kyc`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  return { status: res.status, json: await res.json() };
}

const step = (msg) => console.log(`  ok  ${msg}`);

try {
  console.log(`Smoke test against ${BASE}\n`);
  const health = await fetch(BASE.replace('/api/v1', '') + '/health').then((r) => r.json());
  assert.equal(health.status, 'ok'); step('health check (db + redis)');

  const admin = await login(ADMIN_PHONE, 'Admin', 'seeker');
  const hostPhone = `+9188${String(Date.now()).slice(-8)}`; // a brand-new host every run
  const host = await login(hostPhone, 'Smoke Host', 'host');
  const seeker = await login('+919000000002', 'Demo Seeker', 'seeker');
  assert.ok(admin.user.roles.includes('admin') && host.user.roles.includes('host'));
  step('OTP login for admin, host and seeker');

  const forbidden = await call('GET', '/admin/stats', seeker.token, null, { allowFail: true });
  assert.equal(forbidden.status, 403); step('RBAC: seeker cannot open admin API (403)');

  const title = `Smoke test spot ${Date.now()}`;
  const listingBody = { title, address: 'Smoke Street, New Delhi', lat: 28.6139, lng: 77.209, priceHour: 50, priceDay: 400, amenities: ['CCTV'] };

  const noId = await call('POST', '/listings', host.token, listingBody, { allowFail: true });
  assert.equal(noId.status, 403); assert.equal(noId.json.error.code, 'KYC_REQUIRED');
  step('new host cannot list a space without submitting an ID (KYC_REQUIRED)');

  const bad = await fetch(`${BASE}/kyc`, { method: 'POST', headers: { Authorization: `Bearer ${host.token}` }, body: (() => {
    const fd = new FormData(); fd.append('docType', 'pan'); fd.append('fullName', 'Smoke Host'); fd.append('idLast4', '1234');
    fd.append('document', new Blob(['<script>alert(1)</script> not an image at all'], { type: 'image/png' }), 'evil.png'); return fd; })() });
  assert.equal(bad.status, 400); step('a fake "image" (disguised file) is rejected by the ID upload');

  const sub = await submitKyc(host.token);
  assert.equal(sub.status, 201); assert.equal(sub.json.data.status, 'pending');
  step('host submitted an ID proof (status pending)');

  const again = await submitKyc(host.token);
  assert.equal(again.status, 409); step('a second submission while pending is rejected (409)');

  const listing = await call('POST', '/listings', host.token, listingBody);
  assert.equal(listing.status, 'pending'); step('host created a listing (pending approval)');

  const early = await call('PATCH', `/admin/listings/${listing.id}/status`, admin.token, { status: 'approved' }, { allowFail: true });
  assert.equal(early.status, 400); step('admin cannot approve the listing while the host ID is unverified');

  const queue = await call('GET', '/admin/kyc?status=pending', admin.token);
  const mineKyc = queue.find((k) => k.userId === host.user.id);
  assert.ok(mineKyc && mineKyc.idLast4 === '1234'); step('admin sees the ID in the verification queue (only last 4 digits)');

  const docAsSeeker = await fetch(`${BASE}/admin/kyc/${mineKyc.id}/document`, { headers: { Authorization: `Bearer ${seeker.token}` } });
  assert.equal(docAsSeeker.status, 403);
  const docRes = await fetch(`${BASE}/admin/kyc/${mineKyc.id}/document`, { headers: { Authorization: `Bearer ${admin.token}` } });
  assert.equal(docRes.status, 200); assert.equal(docRes.headers.get('content-type'), 'image/png');
  step('only an admin can open the private ID document');

  await call('PATCH', `/admin/kyc/${mineKyc.id}`, admin.token, { status: 'approved' });
  const me = await call('GET', '/kyc/me', host.token);
  assert.equal(me.status, 'verified'); step('admin verified the ID; host is now verified');

  const before = await call('GET', '/search?lat=28.6139&lng=77.209&radiusKm=5', null);
  assert.ok(!before.some((l) => l.id === listing.id)); step('pending listing is hidden from search');

  await call('PATCH', `/admin/listings/${listing.id}/status`, admin.token, { status: 'approved' });
  const found = await call('GET', '/search?lat=28.6139&lng=77.209&radiusKm=5&maxPrice=100', null);
  assert.ok(found.some((l) => l.id === listing.id)); step('admin approved it, now found by map search');

  const start = new Date(Date.now() + 60 * 1000);
  const end = new Date(start.getTime() + 2 * 3600 * 1000);
  const booking = await call('POST', '/bookings', seeker.token, { listingId: listing.id, start: start.toISOString(), end: end.toISOString() });
  assert.equal(booking.status, 'PENDING'); assert.equal(booking.amount, 100);
  step('seeker booked 2 hours = Rs 100 (slot held, PENDING)');

  const clash = await call('POST', '/bookings', seeker.token, { listingId: listing.id, start: start.toISOString(), end: end.toISOString() }, { allowFail: true });
  assert.equal(clash.status, 409); step('double booking of the same slot is rejected (409)');

  const own = await call('POST', '/bookings', host.token, { listingId: listing.id, start: end.toISOString(), end: new Date(end.getTime() + 3600e3).toISOString() }, { allowFail: true });
  assert.equal(own.status, 403); step('host cannot book their own listing');

  if (!booking.payment?.testMode) { console.log('\nRazorpay keys are set, so the payment step cannot be automated. Stopping here.'); process.exit(0); }
  const paid = await call('POST', '/payments/mock-pay', seeker.token, { bookingId: booking.id });
  assert.equal(paid.status, 'CONFIRMED'); assert.ok(paid.qrToken); step('test payment confirmed the booking and issued a QR code');

  const checked = await call('POST', '/host/checkin', host.token, { token: paid.qrToken });
  assert.equal(checked.status, 'CHECKED_IN'); step('host checked the guest in with the QR code');

  const done = await call('POST', `/host/bookings/${booking.id}/complete`, host.token);
  assert.equal(done.status, 'COMPLETED'); step('host completed the booking');

  await call('POST', `/bookings/${booking.id}/review`, seeker.token, { rating: 5, comment: 'Smoke test review' });
  const reviews = await call('GET', `/listings/${listing.id}/reviews`, null);
  assert.equal(reviews.length, 1); step('seeker left a review');

  const dash = await call('GET', '/host/dashboard', host.token);
  assert.ok(dash.earnings.total >= 88); step(`host dashboard shows earnings (Rs ${dash.earnings.total})`);

  const payouts = await call('GET', '/admin/payouts?status=pending', admin.token);
  const mine = payouts.find((p) => p.listingTitle === title);
  assert.ok(mine && mine.amount === 88); step('admin sees the pending host payout (Rs 100 minus 12% commission)');
  const paidOut = await call('PATCH', `/admin/payouts/${mine.id}`, admin.token, { status: 'paid', reference: 'SMOKE-UTR-1' });
  assert.equal(paidOut.status, 'paid');
  const hostPayouts = await call('GET', '/host/payouts', host.token);
  assert.ok(hostPayouts.some((p) => p.id === mine.id && p.status === 'paid')); step('admin marked the payout paid, host sees it');

  const stats = await call('GET', '/admin/stats', admin.token);
  assert.ok(stats.bookings.COMPLETED >= 1); step('admin stats count the completed booking');

  console.log('\nALL CHECKS PASSED');
} catch (err) {
  console.error(`\nFAILED: ${err.message}`);
  process.exit(1);
}
