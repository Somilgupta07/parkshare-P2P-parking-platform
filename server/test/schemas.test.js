import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyOtpSchema } from '../src/modules/auth/auth.schema.js';
import { createBookingSchema } from '../src/modules/bookings/bookings.schema.js';
import { availabilitySchema, createListingSchema } from '../src/modules/listings/listings.schema.js';
import { searchSchema } from '../src/modules/search/search.schema.js';

const validListing = { title: 'Covered spot', address: 'Connaught Place, Delhi', lat: '28.63', lng: '77.21', priceHour: '40' };

test('listing: valid input is coerced and defaults are applied', () => {
  const v = createListingSchema.parse(validListing);
  assert.equal(v.lat, 28.63);
  assert.equal(v.priceHour, 40);
  assert.deepEqual(v.vehicleTypes, ['car']);
  assert.deepEqual(v.photos, []);
});

test('listing: needs a price, a real latitude and a title', () => {
  assert.throws(() => createListingSchema.parse({ ...validListing, priceHour: undefined }));
  assert.throws(() => createListingSchema.parse({ ...validListing, lat: 120 }));
  assert.throws(() => createListingSchema.parse({ ...validListing, title: 'ab' }));
});

test('availability: closing time must be after opening time; 24:00 is allowed', () => {
  assert.throws(() => availabilitySchema.parse({ rules: [{ dayOfWeek: 1, openTime: '18:00', closeTime: '09:00' }] }));
  assert.throws(() => availabilitySchema.parse({ rules: [{ dayOfWeek: 7, openTime: '09:00', closeTime: '18:00' }] }));
  const ok = availabilitySchema.parse({ rules: [{ dayOfWeek: 0, openTime: '00:00', closeTime: '24:00' }] });
  assert.deepEqual(ok.blackoutDates, []);
});

test('booking: end must be after start', () => {
  const id = '0b0f3a7e-2a54-4a4c-8d66-3d7f6f2f9c11';
  assert.throws(() => createBookingSchema.parse({ listingId: id, start: '2026-12-07T10:00:00Z', end: '2026-12-07T09:00:00Z' }));
  assert.throws(() => createBookingSchema.parse({ listingId: 'nope', start: '2026-12-07T10:00:00Z', end: '2026-12-07T12:00:00Z' }));
  const b = createBookingSchema.parse({ listingId: id, start: '2026-12-07T10:00:00Z', end: '2026-12-07T12:00:00Z' });
  assert.ok(b.start instanceof Date);
});

test('search: amenities string becomes an array, radius defaults, start needs end', () => {
  const q = searchSchema.parse({ lat: '28.6', lng: '77.2', amenities: 'CCTV, Covered' });
  assert.deepEqual(q.amenities, ['CCTV', 'Covered']);
  assert.equal(q.radiusKm, 5);
  assert.equal(q.sort, 'distance');
  assert.throws(() => searchSchema.parse({ lat: 28.6, lng: 77.2, start: '2026-12-07T10:00:00Z' }));
});

test('auth: phone must be E.164 and OTP 6 digits; role defaults to seeker', () => {
  assert.throws(() => verifyOtpSchema.parse({ phone: '9876543210', otp: '123456' }));
  assert.throws(() => verifyOtpSchema.parse({ phone: '+919876543210', otp: '12345' }));
  assert.equal(verifyOtpSchema.parse({ phone: '+919876543210', otp: '123456' }).role, 'seeker');
  assert.throws(() => verifyOtpSchema.parse({ phone: '+919876543210', otp: '123456', role: 'admin' }));
});

import { reviewKycSchema, submitKycSchema } from '../src/modules/kyc/kyc.schema.js';

test('kyc: only the last 4 characters of the ID number are accepted', () => {
  assert.throws(() => submitKycSchema.parse({ docType: 'aadhaar', fullName: 'Asha Rao', idLast4: '123456789012' }));
  assert.throws(() => submitKycSchema.parse({ docType: 'library_card', fullName: 'Asha Rao', idLast4: '1234' }));
  assert.equal(submitKycSchema.parse({ docType: 'pan', fullName: 'Asha Rao', idLast4: '234F' }).idLast4, '234F');
});

test('kyc review: a rejection needs a reason', () => {
  assert.throws(() => reviewKycSchema.parse({ status: 'rejected' }));
  assert.equal(reviewKycSchema.parse({ status: 'approved' }).status, 'approved');
});
