import { query } from '../../config/db.js';
import { redis } from '../../config/redis.js';
import { sha256 } from '../../utils/crypto.js';
import { pageMeta, paginate } from '../../utils/pagination.js';
import { COLS } from '../listings/listings.service.js';

const POINT = 'ST_SetSRID(ST_MakePoint($1::float8,$2::float8),4326)::geography';
const ORDER = { distance: '"distanceM" ASC', price: 'l.price_hour ASC NULLS LAST, "distanceM" ASC', rating: 'l.avg_rating DESC, l.review_count DESC' };

export async function search(q) {
  const timeFiltered = Boolean(q.start && q.end);
  const cacheKey = `search:${sha256(JSON.stringify(q))}`;
  if (!timeFiltered) {
    const hit = await redis.get(cacheKey).catch(() => null);
    if (hit) return JSON.parse(hit);
  }

  const params = [q.lng, q.lat];
  const where = [`l.status = 'approved'`];
  const add = (sql, ...vals) => {
    const start = params.length + 1;
    params.push(...vals);
    where.push(sql.replace(/\{(\d)\}/g, (_, i) => `$${start + Number(i)}`));
  };

  add(`ST_DWithin(l.location, ${POINT}, {0}::float8)`, q.radiusKm * 1000);
  if (q.minPrice != null) add('l.price_hour >= {0}', q.minPrice);
  if (q.maxPrice != null) add('l.price_hour <= {0}', q.maxPrice);
  if (q.amenities.length) add('l.amenities @> {0}::text[]', q.amenities);
  if (q.vehicle) add('{0}::text = ANY(l.vehicle_types)', q.vehicle);
  if (timeFiltered) {
    add(`NOT EXISTS (SELECT 1 FROM bookings b WHERE b.listing_id = l.id
           AND b.status IN ('PENDING','CONFIRMED','CHECKED_IN')
           AND tstzrange(b.start_ts, b.end_ts) && tstzrange({0}::timestamptz, {1}::timestamptz))`, q.start, q.end);
  }

  const w = where.join(' AND ');
  const { limit, offset } = paginate(q);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM listings l WHERE ${w}`, params),
    query(
      `SELECT ${COLS}, ST_Distance(l.location, ${POINT}) AS "distanceM"
       FROM listings l WHERE ${w} ORDER BY ${ORDER[q.sort]} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    ),
  ]);

  const result = { items: rows.map((r) => ({ ...r, distanceKm: Math.round(r.distanceM / 10) / 100 })), meta: pageMeta(n, q) };
  if (!timeFiltered) await redis.set(cacheKey, JSON.stringify(result), 'EX', 20).catch(() => {});
  return result;
}
