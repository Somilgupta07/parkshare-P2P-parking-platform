export const API_ORIGIN = import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL, window.location.origin).origin : '';
export const assetUrl = (u) => (!u ? null : u.startsWith('http') ? u : `${API_ORIGIN}${u}`);
export const money = (n) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;
export const dt = (v) => new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const p2 = (n) => String(n).padStart(2, '0');
export const toLocalInput = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const CITIES = { Delhi: [28.6139, 77.209], Gurugram: [28.4595, 77.0266], Noida: [28.5355, 77.391], Mumbai: [19.076, 72.8777], Bengaluru: [12.9716, 77.5946] };
export const AMENITIES = ['CCTV', 'Covered', 'EV charging', 'Gated'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Same pricing rule as the server (cheapest of hourly vs daily), for the live estimate only.
export function estimate(listing, start, end) {
  const ms = new Date(end) - new Date(start);
  if (!(ms >= 3600000)) return null;
  const hours = Math.ceil(ms / 3600000);
  const byHour = listing.priceHour != null ? hours * listing.priceHour : Infinity;
  const byDay = listing.priceDay != null ? Math.ceil(hours / 24) * listing.priceDay : Infinity;
  const amount = Math.min(byHour, byDay);
  return Number.isFinite(amount) ? { hours, amount } : null;
}
