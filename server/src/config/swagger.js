const ok = { description: 'OK' };
const secured = [{ bearerAuth: [] }];
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const page = [
  { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
];
const q = (name, extra = {}) => ({ name, in: 'query', schema: { type: 'string', ...extra } });
const body = (props, required = Object.keys(props)) => ({
  required: true, content: { 'application/json': { schema: { type: 'object', required, properties: props } } },
});

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'ParkShare API', version: '1.0.0', description: 'P2P parking marketplace. All responses: { success, data, meta? } or { success:false, error }.' },
  servers: [{ url: '/api/v1' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/auth/request-otp': { post: { tags: ['Auth'], summary: 'Send OTP to phone', requestBody: body({ phone: { type: 'string', example: '+919876543210' } }), responses: { 200: ok, 429: { description: 'Rate limited' } } } },
    '/auth/verify-otp': { post: { tags: ['Auth'], summary: 'Verify OTP, returns access token + sets refresh cookie',
      requestBody: body({ phone: { type: 'string' }, otp: { type: 'string', example: '123456' }, name: { type: 'string' }, role: { type: 'string', enum: ['seeker', 'host'] } }, ['phone', 'otp']), responses: { 200: ok, 401: { description: 'Invalid OTP' } } } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate refresh token (cookie) and get a new access token', responses: { 200: ok, 401: { description: 'Invalid token' } } } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Revoke refresh token', responses: { 200: ok } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Current user', security: secured, responses: { 200: ok } } },
    '/users/me': {
      get: { tags: ['Users'], summary: 'Get my profile', security: secured, responses: { 200: ok } },
      patch: { tags: ['Users'], summary: 'Update my name/email', security: secured, requestBody: body({ name: { type: 'string' }, email: { type: 'string' } }, []), responses: { 200: ok } },
    },
    '/users/me/become-host': { post: { tags: ['Users'], summary: 'Add host role; returns a fresh access token', security: secured, responses: { 200: ok } } },
    '/admin/stats': { get: { tags: ['Admin'], summary: 'Dashboard counts', security: secured, responses: { 200: ok, 403: { description: 'Not admin' } } } },
    '/admin/users': { get: { tags: ['Admin'], summary: 'List users', security: secured, parameters: [...page, q('search'), q('role', { enum: ['seeker', 'host', 'admin'] }), q('status', { enum: ['active', 'blocked'] })], responses: { 200: ok } } },
    '/admin/users/{id}/status': { patch: { tags: ['Admin'], summary: 'Block / unblock user', security: secured, parameters: [id], requestBody: body({ status: { type: 'string', enum: ['active', 'blocked'] } }), responses: { 200: ok } } },
    '/admin/listings': { get: { tags: ['Admin'], summary: 'List listings (filter by status)', security: secured, parameters: [...page, q('search'), q('status', { enum: ['draft', 'pending', 'approved', 'rejected', 'inactive'] })], responses: { 200: ok } } },
    '/admin/listings/{id}/status': { patch: { tags: ['Admin'], summary: 'Approve / reject listing', security: secured, parameters: [id], requestBody: body({ status: { type: 'string', enum: ['approved', 'rejected'] }, reason: { type: 'string' } }, ['status']), responses: { 200: ok } } },
    '/admin/bookings': { get: { tags: ['Admin'], summary: 'List bookings', security: secured, parameters: [...page, q('status')], responses: { 200: ok } } },
  },
};

// ---- Listings / Search / Bookings / Payments / Host ------------------------------------
const lid = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const listingBody = {
  title: { type: 'string' }, description: { type: 'string' }, address: { type: 'string' },
  lat: { type: 'number', example: 28.6315 }, lng: { type: 'number', example: 77.2167 },
  priceHour: { type: 'number', example: 40 }, priceDay: { type: 'number', example: 300 }, priceMonth: { type: 'number' },
  amenities: { type: 'array', items: { type: 'string' } },
  vehicleTypes: { type: 'array', items: { type: 'string', enum: ['car', 'bike', 'suv', 'ev'] } },
  photos: { type: 'array', items: { type: 'string' }, description: 'URLs returned by POST /uploads' },
};
Object.assign(openapi.paths, {
  '/listings': { post: { tags: ['Listings'], summary: 'Create listing (host). Starts as pending until an admin approves', security: secured, requestBody: body(listingBody, ['title', 'address', 'lat', 'lng']), responses: { 201: ok } } },
  '/listings/mine': { get: { tags: ['Listings'], summary: 'My listings (host)', security: secured, responses: { 200: ok } } },
  '/listings/{id}': {
    get: { tags: ['Listings'], summary: 'Listing detail (approved only, unless owner/admin)', parameters: [lid], responses: { 200: ok, 404: { description: 'Not found' } } },
    patch: { tags: ['Listings'], summary: 'Update my listing (a rejected listing returns to pending)', security: secured, parameters: [lid], requestBody: body(listingBody, []), responses: { 200: ok } },
  },
  '/listings/{id}/active': { patch: { tags: ['Listings'], summary: 'Deactivate / activate (approved <-> inactive)', security: secured, parameters: [lid], requestBody: body({ active: { type: 'boolean' } }), responses: { 200: ok } } },
  '/listings/{id}/availability': {
    get: { tags: ['Listings'], summary: 'Weekly opening rules + blackout dates', parameters: [lid], responses: { 200: ok } },
    put: { tags: ['Listings'], summary: 'Replace availability. No rules = open 24/7', security: secured, parameters: [lid],
      requestBody: body({ rules: { type: 'array', items: { type: 'object', properties: { dayOfWeek: { type: 'integer', description: '0=Sunday' }, openTime: { type: 'string', example: '09:00' }, closeTime: { type: 'string', example: '18:00' } } } }, blackoutDates: { type: 'array', items: { type: 'string', example: '2026-12-25' } } }, ['rules']), responses: { 200: ok } },
  },
  '/listings/{id}/reviews': { get: { tags: ['Reviews'], summary: 'Reviews of a listing', parameters: [lid, ...page], responses: { 200: ok } } },
  '/uploads': { post: { tags: ['Listings'], summary: 'Upload up to 8 photos (multipart field "photos", host only). Returns URLs', security: secured, responses: { 201: ok } } },
  '/search': { get: { tags: ['Search'], summary: 'Find parking near a point (PostGIS radius search)', parameters: [
    { name: 'lat', in: 'query', required: true, schema: { type: 'number', example: 28.6139 } },
    { name: 'lng', in: 'query', required: true, schema: { type: 'number', example: 77.209 } },
    { name: 'radiusKm', in: 'query', schema: { type: 'number', default: 5 } }, q('minPrice'), q('maxPrice'),
    q('vehicle', { enum: ['car', 'bike', 'suv', 'ev'] }), q('amenities', { example: 'CCTV,Covered' }),
    q('start', { format: 'date-time' }), q('end', { format: 'date-time' }), q('sort', { enum: ['distance', 'price', 'rating'] }), ...page], responses: { 200: ok } } },
  '/bookings': { post: { tags: ['Bookings'], summary: 'Book a slot. Holds it for 10 minutes until paid', security: secured,
    requestBody: body({ listingId: { type: 'string', format: 'uuid' }, start: { type: 'string', format: 'date-time' }, end: { type: 'string', format: 'date-time' } }), responses: { 201: ok, 409: { description: 'Slot already booked' } } } },
  '/bookings/mine': { get: { tags: ['Bookings'], summary: 'My bookings', security: secured, responses: { 200: ok } } },
  '/bookings/{id}': { get: { tags: ['Bookings'], summary: 'Booking detail (QR token + payment order for the seeker)', security: secured, parameters: [lid], responses: { 200: ok } } },
  '/bookings/{id}/cancel': { post: { tags: ['Bookings'], summary: 'Cancel. Full refund if 2+ hours before start', security: secured, parameters: [lid], responses: { 200: ok } } },
  '/bookings/{id}/review': { post: { tags: ['Reviews'], summary: 'Review a completed booking', security: secured, parameters: [lid], requestBody: body({ rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }, ['rating']), responses: { 201: ok } } },
  '/payments/verify': { post: { tags: ['Payments'], summary: 'Confirm a Razorpay Checkout payment (signature verified)', security: secured,
    requestBody: body({ razorpay_order_id: { type: 'string' }, razorpay_payment_id: { type: 'string' }, razorpay_signature: { type: 'string' } }), responses: { 200: ok } } },
  '/payments/mock-pay': { post: { tags: ['Payments'], summary: 'TEST MODE ONLY (no Razorpay keys, non-production): mark booking as paid', security: secured, requestBody: body({ bookingId: { type: 'string', format: 'uuid' } }), responses: { 200: ok } } },
  '/payments/webhook': { post: { tags: ['Payments'], summary: 'Razorpay webhook (payment.captured). Needs X-Razorpay-Signature', responses: { 200: ok } } },
  '/host/dashboard': { get: { tags: ['Host'], summary: 'Counts, earnings and upcoming bookings', security: secured, responses: { 200: ok } } },
  '/host/bookings': { get: { tags: ['Host'], summary: 'Bookings on my listings', security: secured, parameters: [...page, q('status')], responses: { 200: ok } } },
  '/host/checkin': { post: { tags: ['Host'], summary: 'Check a seeker in by QR token (opens 15 min before start)', security: secured, requestBody: body({ token: { type: 'string' } }), responses: { 200: ok } } },
  '/host/bookings/{id}/complete': { post: { tags: ['Host'], summary: 'Mark a checked-in booking completed', security: secured, parameters: [lid], responses: { 200: ok } } },
});

Object.assign(openapi.paths, {
  '/admin/payouts': { get: { tags: ['Admin'], summary: 'Host payouts ledger', security: secured, parameters: [...page, q('status', { enum: ['pending', 'processing', 'paid', 'failed'] })], responses: { 200: ok } } },
  '/admin/payouts/{id}': { patch: { tags: ['Admin'], summary: 'Mark a payout processing / paid / failed (after you transferred the money)', security: secured, parameters: [lid],
    requestBody: body({ status: { type: 'string', enum: ['processing', 'paid', 'failed'] }, reference: { type: 'string', description: 'UPI / bank transfer reference' } }, ['status']), responses: { 200: ok } } },
  '/host/payouts': { get: { tags: ['Host'], summary: 'My payouts', security: secured, parameters: [...page], responses: { 200: ok } } },
});

Object.assign(openapi.paths, {
  '/kyc/me': { get: { tags: ['ID verification'], summary: 'My ID verification status (host)', security: secured, responses: { 200: ok } } },
  '/kyc': { post: { tags: ['ID verification'], summary: 'Submit ID proof (multipart: docType, fullName, idLast4, document file JPG/PNG/WebP/PDF max 3 MB). Required before listing', security: secured,
    requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['docType', 'fullName', 'idLast4', 'document'], properties: {
      docType: { type: 'string', enum: ['aadhaar', 'pan', 'driving_license', 'voter_id', 'passport'] }, fullName: { type: 'string' },
      idLast4: { type: 'string', description: 'Last 4 characters of the ID number only' }, document: { type: 'string', format: 'binary' } } } } } }, responses: { 201: ok, 409: { description: 'Already pending or verified' } } } },
  '/admin/kyc': { get: { tags: ['Admin'], summary: 'ID verification queue', security: secured, parameters: [...page, q('status', { enum: ['pending', 'approved', 'rejected'] })], responses: { 200: ok } } },
  '/admin/kyc/{id}/document': { get: { tags: ['Admin'], summary: 'View the private ID document (audit-logged)', security: secured, parameters: [lid], responses: { 200: { description: 'Image or PDF' } } } },
  '/admin/kyc/{id}': { patch: { tags: ['Admin'], summary: 'Approve or reject an ID (reason required to reject)', security: secured, parameters: [lid],
    requestBody: body({ status: { type: 'string', enum: ['approved', 'rejected'] }, reason: { type: 'string' } }, ['status']), responses: { 200: ok } } },
});
