import { ApiError } from '../../utils/ApiError.js';

export const round2 = (n) => Math.round(n * 100) / 100;
const HOUR = 3600 * 1000;

// Cheapest of (hours x hourly price) and (days x daily price). Min 1 hour, max 30 days.
export function calcAmount(listing, start, end, commissionPercent = 0) {
  const ms = end.getTime() - start.getTime();
  if (ms < HOUR) throw ApiError.badRequest('Minimum booking duration is 1 hour');
  const hours = Math.ceil(ms / HOUR);
  if (hours > 24 * 30) throw ApiError.badRequest('Maximum booking duration is 30 days');

  const byHour = listing.price_hour != null ? hours * listing.price_hour : Infinity;
  const byDay = listing.price_day != null ? Math.ceil(hours / 24) * listing.price_day : Infinity;
  const amount = Math.min(byHour, byDay);
  if (!Number.isFinite(amount)) throw ApiError.badRequest('This listing has no price for the selected duration');

  return { hours, amount: round2(amount), commission: round2((amount * commissionPercent) / 100) };
}

const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// Weekday, "HH:MM" and "YYYY-MM-DD" of an instant in a given IANA timezone.
export function localParts(date, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return { dow: DOW[parts.weekday], time: `${parts.hour}:${parts.minute}`, date: `${parts.year}-${parts.month}-${parts.day}` };
}

// rules: [{dayOfWeek, openTime:'HH:MM', closeTime:'HH:MM'}]. No rules = open 24/7. Checked every 30 minutes.
export function isWithinAvailability({ rules = [], blackouts = [], start, end, tz }) {
  const blocked = new Set(blackouts);
  for (let t = start.getTime(); t < end.getTime(); t += 30 * 60 * 1000) {
    const { dow, time, date } = localParts(new Date(t), tz);
    if (blocked.has(date)) return false;
    if (rules.length && !rules.some((r) => r.dayOfWeek === dow && time >= r.openTime && time < r.closeTime)) return false;
  }
  return true;
}
