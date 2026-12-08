import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';

export const COLS = `l.id, l.host_id AS "hostId", l.title, l.description, l.address,
  ST_Y(l.location::geometry) AS lat, ST_X(l.location::geometry) AS lng,
  l.price_hour AS "priceHour", l.price_day AS "priceDay", l.price_month AS "priceMonth",
  l.amenities, l.vehicle_types AS "vehicleTypes", l.photos, l.status,
  l.rejection_reason AS "rejectionReason", l.avg_rating AS "avgRating", l.review_count AS "reviewCount",
  l.created_at AS "createdAt"`;

const isAdmin = (u) => u?.roles?.includes('admin');

async function loadOwned(id, user) {
  const { rows: [l] } = await query('SELECT id, host_id, status FROM listings WHERE id = $1', [id]);
  if (!l) throw ApiError.notFound('Listing not found');
  if (l.host_id !== user.id && !isAdmin(user)) throw ApiError.forbidden('This is not your listing');
  return l;
}

export async function create(hostId, b) {
  const { rows: [h] } = await query('SELECT kyc_status FROM users WHERE id = $1', [hostId]);
  if (!['pending', 'verified'].includes(h?.kyc_status)) {
    throw new ApiError(403, 'Submit your ID proof before listing a parking space', 'KYC_REQUIRED');
  }
  const { rows: [row] } = await query(
    `INSERT INTO listings (host_id, title, description, address, location, price_hour, price_day, price_month, amenities, vehicle_types, photos)
     VALUES ($1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5::float8,$6::float8),4326)::geography,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [hostId, b.title, b.description ?? null, b.address, b.lng, b.lat, b.priceHour ?? null, b.priceDay ?? null,
      b.priceMonth ?? null, b.amenities, b.vehicleTypes, b.photos],
  );
  return getPublic(row.id, { id: hostId, roles: ['host'] });
}

export async function getPublic(id, user) {
  const { rows: [l] } = await query(
    `SELECT ${COLS}, u.name AS "hostName" FROM listings l JOIN users u ON u.id = l.host_id WHERE l.id = $1`, [id]);
  if (!l) throw ApiError.notFound('Listing not found');
  if (l.status !== 'approved' && l.hostId !== user?.id && !isAdmin(user)) throw ApiError.notFound('Listing not found');
  return l;
}

export async function listMine(hostId) {
  const { rows } = await query(`SELECT ${COLS} FROM listings l WHERE l.host_id = $1 ORDER BY l.created_at DESC`, [hostId]);
  return rows;
}

const COLUMN_MAP = {
  title: 'title', description: 'description', address: 'address', priceHour: 'price_hour', priceDay: 'price_day',
  priceMonth: 'price_month', amenities: 'amenities', vehicleTypes: 'vehicle_types', photos: 'photos',
};

export async function update(id, user, body) {
  const listing = await loadOwned(id, user);
  const sets = [];
  const params = [id];
  for (const [key, col] of Object.entries(COLUMN_MAP)) {
    if (body[key] !== undefined) { params.push(body[key]); sets.push(`${col} = $${params.length}`); }
  }
  if (body.lat !== undefined && body.lng !== undefined) {
    params.push(body.lng, body.lat);
    sets.push(`location = ST_SetSRID(ST_MakePoint($${params.length - 1}::float8,$${params.length}::float8),4326)::geography`);
  }
  if (!sets.length) throw ApiError.badRequest('Nothing to update');
  if (listing.status === 'rejected') sets.push(`status = 'pending'`, 'rejection_reason = NULL'); // resubmit after fixing
  await query(`UPDATE listings SET ${sets.join(', ')} WHERE id = $1`, params);
  return getPublic(id, user);
}

// Host switch: approved <-> inactive (hides the listing from search without re-approval).
export async function setActive(id, user, active) {
  const l = await loadOwned(id, user);
  const from = active ? 'inactive' : 'approved';
  if (l.status !== from) throw ApiError.badRequest(active ? 'Only a deactivated listing can be activated' : 'Only an approved listing can be deactivated');
  await query('UPDATE listings SET status = $2 WHERE id = $1', [id, active ? 'approved' : 'inactive']);
  return getPublic(id, user);
}

export async function getAvailability(listingId) {
  const [rules, blackouts] = await Promise.all([
    query(`SELECT day_of_week AS "dayOfWeek", to_char(open_time,'HH24:MI') AS "openTime", to_char(close_time,'HH24:MI') AS "closeTime"
           FROM availability_rules WHERE listing_id = $1 ORDER BY day_of_week, open_time`, [listingId]),
    query(`SELECT to_char(date,'YYYY-MM-DD') AS d FROM blackout_dates WHERE listing_id = $1 AND date >= current_date - 1 ORDER BY date`, [listingId]),
  ]);
  return { rules: rules.rows, blackoutDates: blackouts.rows.map((r) => r.d) };
}

export async function setAvailability(id, user, { rules, blackoutDates }) {
  await loadOwned(id, user);
  await withTransaction(async (c) => {
    await c.query('DELETE FROM availability_rules WHERE listing_id = $1', [id]);
    await c.query('DELETE FROM blackout_dates WHERE listing_id = $1', [id]);
    if (rules.length) {
      await c.query(
        `INSERT INTO availability_rules (listing_id, day_of_week, open_time, close_time)
         SELECT $1, d, o::time, c::time FROM unnest($2::int[], $3::text[], $4::text[]) AS t(d, o, c)`,
        [id, rules.map((r) => r.dayOfWeek), rules.map((r) => r.openTime), rules.map((r) => r.closeTime)],
      );
    }
    if (blackoutDates.length) {
      await c.query(
        'INSERT INTO blackout_dates (listing_id, date) SELECT $1, d::date FROM unnest($2::text[]) AS d ON CONFLICT DO NOTHING',
        [id, blackoutDates],
      );
    }
  });
  return getAvailability(id);
}
