import { query, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ApiError } from '../../utils/ApiError.js';
import { hmac, safeEqual } from '../../utils/crypto.js';
import { notifyUser } from '../../utils/notify.js';
import { createOrder, razorpayEnabled, razorpayKeyId, refund } from '../../utils/razorpay.js';
import { calcAmount, isWithinAvailability } from './rules.js';

const HOLD_MINUTES = 10;
const CHECKIN_EARLY_MS = 15 * 60 * 1000;
const REFUND_CUTOFF_MS = 2 * 3600 * 1000;

// ---- QR token: "<bookingId>.<signature>" - the host scans/enters it at the gate -------------
const qrSig = (id) => hmac(env.JWT_ACCESS_SECRET, `qr:${id}`).slice(0, 32);
export const makeQrToken = (id) => `${id}.${qrSig(id)}`;
export function parseQrToken(token) {
  const [id, sig] = String(token).split('.');
  if (!id || !sig || !safeEqual(sig, qrSig(id))) throw ApiError.badRequest('Invalid QR code');
  return id;
}

// ---- Housekeeping (called by the background job and before every new booking) ---------------
export async function expireStale() {
  const { rowCount } = await query(`UPDATE bookings SET status = 'EXPIRED' WHERE status = 'PENDING' AND expires_at < now()`);
  if (rowCount) await query(`UPDATE payments SET status = 'failed' WHERE status = 'created' AND booking_id IN (SELECT id FROM bookings WHERE status = 'EXPIRED')`);
  const done = await query(`UPDATE bookings SET status = 'COMPLETED' WHERE status = 'CHECKED_IN' AND end_ts < now()`);
  return { expired: rowCount, completed: done.rowCount };
}

// ---- Create ---------------------------------------------------------------------------------
export async function createBooking(user, { listingId, start, end }) {
  await expireStale();
  const { rows: [l] } = await query('SELECT id, host_id, status, price_hour, price_day FROM listings WHERE id = $1', [listingId]);
  if (!l || l.status !== 'approved') throw ApiError.notFound('Listing not available');
  if (l.host_id === user.id) throw ApiError.forbidden('You cannot book your own listing');
  if (start.getTime() < Date.now() - 5 * 60 * 1000) throw ApiError.badRequest('Start time is in the past');

  const { amount, commission } = calcAmount(l, start, end, env.COMMISSION_PERCENT);

  const [rules, blackouts] = await Promise.all([
    query(`SELECT day_of_week AS "dayOfWeek", to_char(open_time,'HH24:MI') AS "openTime", to_char(close_time,'HH24:MI') AS "closeTime"
           FROM availability_rules WHERE listing_id = $1`, [l.id]),
    query(`SELECT to_char(date,'YYYY-MM-DD') AS d FROM blackout_dates WHERE listing_id = $1`, [l.id]),
  ]);
  if (!isWithinAvailability({ rules: rules.rows, blackouts: blackouts.rows.map((r) => r.d), start, end, tz: env.TIMEZONE })) {
    throw ApiError.badRequest('The host is not available for the selected time');
  }

  // The DB exclusion constraint rejects overlapping bookings (error 23P01 -> 409 BOOKING_OVERLAP).
  const { rows: [b] } = await query(
    `INSERT INTO bookings (listing_id, seeker_id, start_ts, end_ts, amount, commission, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(mins => $7::int)) RETURNING id`,
    [l.id, user.id, start, end, amount, commission, HOLD_MINUTES],
  );

  try {
    const order = await createOrder({ amountPaise: Math.round(amount * 100), receipt: b.id });
    await query('INSERT INTO payments (booking_id, razorpay_order_id, amount) VALUES ($1,$2,$3)', [b.id, order.id, amount]);
  } catch (err) {
    logger.error({ err }, 'payment order creation failed');
    await query(`UPDATE bookings SET status = 'CANCELLED' WHERE id = $1`, [b.id]);
    throw new ApiError(502, 'Payment gateway unavailable, please try again', 'PAYMENT_GATEWAY_ERROR');
  }
  return getBooking(b.id, user);
}

// ---- Read -----------------------------------------------------------------------------------
const BOOKING_SQL = `
  SELECT b.id, b.status, b.amount, b.commission, b.start_ts AS "startTs", b.end_ts AS "endTs",
         b.qr_token AS "qrToken", b.expires_at AS "expiresAt", b.seeker_id AS "seekerId", b.created_at AS "createdAt",
         l.id AS "listingId", l.title, l.address, l.host_id AS "hostId", l.photos[1] AS photo,
         ST_Y(l.location::geometry) AS lat, ST_X(l.location::geometry) AS lng,
         hu.name AS "hostName", hu.phone AS "hostPhone", su.name AS "seekerName",
         p.razorpay_order_id AS "orderId", p.status AS "paymentStatus",
         EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS reviewed
  FROM bookings b
  JOIN listings l ON l.id = b.listing_id
  JOIN users hu ON hu.id = l.host_id
  JOIN users su ON su.id = b.seeker_id
  LEFT JOIN LATERAL (SELECT * FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1) p ON true`;

function shape(r, user) {
  const isSeeker = r.seekerId === user.id;
  const isHost = r.hostId === user.id;
  const confirmed = ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(r.status);
  return {
    id: r.id, status: r.status, amount: r.amount, startTs: r.startTs, endTs: r.endTs, expiresAt: r.expiresAt, createdAt: r.createdAt,
    commission: isSeeker ? undefined : r.commission,
    hostEarning: isSeeker ? undefined : r.amount - r.commission,
    listing: { id: r.listingId, title: r.title, address: r.address, lat: r.lat, lng: r.lng, photo: r.photo },
    host: { name: r.hostName, phone: confirmed ? r.hostPhone : undefined },
    seeker: { name: r.seekerName },
    qrToken: isSeeker && ['CONFIRMED', 'CHECKED_IN'].includes(r.status) ? r.qrToken : undefined,
    payment: isSeeker && r.status === 'PENDING' && r.orderId
      ? { orderId: r.orderId, keyId: razorpayKeyId, amount: r.amount, currency: 'INR', testMode: !razorpayEnabled } : undefined,
    refundPolicy: 'Full refund if cancelled at least 2 hours before the start time',
    canReview: isSeeker && r.status === 'COMPLETED' && !r.reviewed,
    reviewed: r.reviewed,
    canCheckIn: isHost && r.status === 'CONFIRMED',
    canComplete: isHost && r.status === 'CHECKED_IN',
  };
}

export async function getBooking(id, user) {
  const { rows: [r] } = await query(`${BOOKING_SQL} WHERE b.id = $1`, [id]);
  if (!r || (r.seekerId !== user.id && r.hostId !== user.id && !user.roles?.includes('admin'))) throw ApiError.notFound('Booking not found');
  return shape(r, user);
}

export async function listMine(user) {
  await expireStale();
  const { rows } = await query(`${BOOKING_SQL} WHERE b.seeker_id = $1 ORDER BY b.start_ts DESC LIMIT 100`, [user.id]);
  return rows.map((r) => shape(r, user));
}

// ---- Payment confirmation (called by webhook, checkout verify, or test-mode pay) -------------
export async function confirmPayment({ orderId, paymentId, expectSeekerId }) {
  let lateRefund = null;
  const result = await withTransaction(async (c) => {
    const { rows: [p] } = await c.query('SELECT * FROM payments WHERE razorpay_order_id = $1 FOR UPDATE', [orderId]);
    if (!p) throw ApiError.notFound('Payment not found');
    const { rows: [b] } = await c.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [p.booking_id]);
    if (expectSeekerId && b.seeker_id !== expectSeekerId) throw ApiError.forbidden('Not your booking');
    if (p.status === 'captured' || p.status === 'refunded') return { bookingId: b.id, already: true };

    if (b.status !== 'PENDING') {
      // Paid after the hold expired / booking cancelled: keep the money record and refund automatically.
      await c.query(`UPDATE payments SET status = 'captured', razorpay_payment_id = $2 WHERE id = $1`, [p.id, paymentId]);
      lateRefund = { id: p.id, paymentId, amount: p.amount };
      return { bookingId: b.id, late: true };
    }

    await c.query(`UPDATE bookings SET status = 'CONFIRMED', qr_token = $2, expires_at = NULL WHERE id = $1`, [b.id, makeQrToken(b.id)]);
    await c.query(`UPDATE payments SET status = 'captured', razorpay_payment_id = $2 WHERE id = $1`, [p.id, paymentId]);
    await c.query(
      `INSERT INTO payouts (host_id, booking_id, amount)
       SELECT l.host_id, b.id, b.amount - b.commission FROM bookings b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1`, [b.id]);
    return { bookingId: b.id, confirmed: true, seekerId: b.seeker_id, listingId: b.listing_id };
  });

  if (lateRefund) {
    try {
      await refund(lateRefund.paymentId, Math.round(lateRefund.amount * 100));
      await query(`UPDATE payments SET status = 'refunded' WHERE id = $1`, [lateRefund.id]);
    } catch (err) { logger.error({ err, bookingId: result.bookingId }, 'LATE PAYMENT REFUND FAILED - refund manually'); }
    throw ApiError.conflict('Payment arrived after the booking expired. It will be refunded.');
  }
  if (result.confirmed) {
    const { rows: [info] } = await query(
      'SELECT l.title, l.host_id, b.start_ts FROM bookings b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1', [result.bookingId]);
    notifyUser(result.seekerId, `ParkShare: booking confirmed for ${info.title}. Show your QR code at arrival.`);
    notifyUser(info.host_id, `ParkShare: new confirmed booking for ${info.title}.`);
  }
  return result;
}

export async function orderForBooking(bookingId, seekerId) {
  const { rows: [p] } = await query(
    `SELECT p.razorpay_order_id FROM payments p JOIN bookings b ON b.id = p.booking_id
     WHERE b.id = $1 AND b.seeker_id = $2 ORDER BY p.created_at DESC LIMIT 1`, [bookingId, seekerId]);
  if (!p) throw ApiError.notFound('Booking not found');
  return p.razorpay_order_id;
}

// ---- Cancel ---------------------------------------------------------------------------------
export async function cancelBooking(user, id) {
  const r = await withTransaction(async (c) => {
    const { rows: [b] } = await c.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [id]);
    if (!b || b.seeker_id !== user.id) throw ApiError.notFound('Booking not found');
    if (!['PENDING', 'CONFIRMED'].includes(b.status)) throw ApiError.badRequest('This booking cannot be cancelled');
    const eligible = b.status === 'CONFIRMED' && new Date(b.start_ts).getTime() - Date.now() >= REFUND_CUTOFF_MS;
    await c.query(`UPDATE bookings SET status = 'CANCELLED', qr_token = NULL WHERE id = $1`, [id]);
    if (eligible) await c.query(`UPDATE payouts SET status = 'failed' WHERE booking_id = $1 AND status = 'pending'`, [id]);
    const { rows: [p] } = await c.query(`SELECT * FROM payments WHERE booking_id = $1 AND status = 'captured'`, [id]);
    return { p, eligible };
  });

  let refunded = false;
  if (r.p && r.eligible) {
    try {
      await refund(r.p.razorpay_payment_id, Math.round(r.p.amount * 100));
      await query(`UPDATE payments SET status = 'refunded' WHERE id = $1`, [r.p.id]);
      refunded = true;
    } catch (err) { logger.error({ err, bookingId: id }, 'refund failed - refund manually'); }
  }
  return { status: 'CANCELLED', refunded, message: refunded ? 'Cancelled. Refund initiated.' : r.p ? 'Cancelled. No refund (less than 2 hours before start).' : 'Cancelled.' };
}

// ---- Host actions ---------------------------------------------------------------------------
export async function checkIn(host, token) {
  const id = parseQrToken(token);
  const { rows: [b] } = await query(
    `SELECT b.*, l.host_id, l.title FROM bookings b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1`, [id]);
  if (!b) throw ApiError.notFound('Booking not found');
  if (b.host_id !== host.id && !host.roles?.includes('admin')) throw ApiError.forbidden('This booking is for another host');
  if (b.status === 'CHECKED_IN') throw ApiError.badRequest('Already checked in');
  if (b.status !== 'CONFIRMED') throw ApiError.badRequest(`Booking is ${b.status.toLowerCase()}, cannot check in`);
  const now = Date.now();
  if (now < new Date(b.start_ts).getTime() - CHECKIN_EARLY_MS) throw ApiError.badRequest('Too early. Check-in opens 15 minutes before the start time');
  if (now > new Date(b.end_ts).getTime()) throw ApiError.badRequest('This booking has already ended');
  await query(`UPDATE bookings SET status = 'CHECKED_IN' WHERE id = $1`, [id]);
  return getBooking(id, host);
}

export async function completeBooking(host, id) {
  const { rows: [b] } = await query(
    `SELECT b.status, l.host_id FROM bookings b JOIN listings l ON l.id = b.listing_id WHERE b.id = $1`, [id]);
  if (!b || (b.host_id !== host.id && !host.roles?.includes('admin'))) throw ApiError.notFound('Booking not found');
  if (b.status !== 'CHECKED_IN') throw ApiError.badRequest('Only checked-in bookings can be completed');
  await query(`UPDATE bookings SET status = 'COMPLETED' WHERE id = $1`, [id]);
  return getBooking(id, host);
}
