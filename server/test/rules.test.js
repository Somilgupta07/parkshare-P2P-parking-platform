import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcAmount, isWithinAvailability, localParts } from '../src/modules/bookings/rules.js';

const d = (iso) => new Date(iso);
const listing = { price_hour: 40, price_day: 300 };

test('hourly price for short stays, rounded up to whole hours', () => {
  const r = calcAmount(listing, d('2026-12-07T04:30:00Z'), d('2026-12-07T07:00:00Z'), 12); // 2.5h -> 3h
  assert.equal(r.hours, 3);
  assert.equal(r.amount, 120);
  assert.equal(r.commission, 14.4);
});

test('daily price wins when cheaper', () => {
  const r = calcAmount(listing, d('2026-12-07T00:00:00Z'), d('2026-12-07T10:00:00Z'), 0); // 10h*40=400 > 1 day 300
  assert.equal(r.amount, 300);
});

test('multi-day uses ceil(days) x daily price', () => {
  const r = calcAmount(listing, d('2026-12-07T00:00:00Z'), d('2026-12-09T06:00:00Z'), 0); // 54h -> 3 days -> 900 vs 2160
  assert.equal(r.amount, 900);
});

test('rejects under 1 hour, over 30 days, and listings with no usable price', () => {
  assert.throws(() => calcAmount(listing, d('2026-12-07T00:00:00Z'), d('2026-12-07T00:30:00Z')), /Minimum/);
  assert.throws(() => calcAmount(listing, d('2026-12-07T00:00:00Z'), d('2027-02-01T00:00:00Z')), /Maximum/);
  assert.throws(() => calcAmount({ price_hour: null, price_day: null }, d('2026-12-07T00:00:00Z'), d('2026-12-07T05:00:00Z')), /no price/);
});

test('localParts converts to the listing timezone (IST = UTC+5:30)', () => {
  const p = localParts(d('2026-12-07T04:30:00Z'), 'Asia/Kolkata'); // Monday 10:00 IST
  assert.deepEqual(p, { dow: 1, time: '10:00', date: '2026-12-07' });
});

test('availability rules are checked in listing local time', () => {
  const rules = [{ dayOfWeek: 1, openTime: '09:00', closeTime: '18:00' }]; // Mondays 9-18 IST
  const tz = 'Asia/Kolkata';
  assert.ok(isWithinAvailability({ rules, start: d('2026-12-07T04:30:00Z'), end: d('2026-12-07T06:30:00Z'), tz })); // 10-12 IST
  assert.ok(!isWithinAvailability({ rules, start: d('2026-12-07T11:30:00Z'), end: d('2026-12-07T13:30:00Z'), tz })); // 17-19 IST
  assert.ok(!isWithinAvailability({ rules, start: d('2026-12-08T04:30:00Z'), end: d('2026-12-08T06:30:00Z'), tz })); // Tuesday
});

test('no rules means open 24/7, blackout dates always block', () => {
  const tz = 'Asia/Kolkata';
  const start = d('2026-12-07T04:30:00Z'), end = d('2026-12-07T06:30:00Z');
  assert.ok(isWithinAvailability({ start, end, tz }));
  assert.ok(!isWithinAvailability({ blackouts: ['2026-12-07'], start, end, tz }));
});
