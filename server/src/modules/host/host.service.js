import { query } from '../../config/db.js';
import { pageMeta, paginate } from '../../utils/pagination.js';

export async function dashboard(hostId) {
  const [listings, bookings, earnings, upcoming] = await Promise.all([
    query('SELECT status, count(*)::int AS n FROM listings WHERE host_id = $1 GROUP BY status', [hostId]),
    query(`SELECT b.status, count(*)::int AS n FROM bookings b JOIN listings l ON l.id = b.listing_id
           WHERE l.host_id = $1 GROUP BY b.status`, [hostId]),
    query(`SELECT COALESCE(sum(amount) FILTER (WHERE status IN ('pending','processing')), 0) AS pending,
                  COALESCE(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
                  COALESCE(sum(amount) FILTER (WHERE status <> 'failed'), 0) AS total
           FROM payouts WHERE host_id = $1`, [hostId]),
    query(`SELECT b.id, b.status, b.start_ts AS "startTs", b.end_ts AS "endTs", b.amount - b.commission AS earning,
                  l.title, su.name AS "seekerName"
           FROM bookings b JOIN listings l ON l.id = b.listing_id JOIN users su ON su.id = b.seeker_id
           WHERE l.host_id = $1 AND b.status IN ('CONFIRMED','CHECKED_IN') AND b.end_ts > now()
           ORDER BY b.start_ts LIMIT 10`, [hostId]),
  ]);
  const map = (rows) => Object.fromEntries(rows.map((r) => [r.status, r.n]));
  return { listings: map(listings.rows), bookings: map(bookings.rows), earnings: earnings.rows[0], upcoming: upcoming.rows };
}

export async function listBookings(hostId, { status, ...pg }) {
  const params = [hostId];
  let where = 'WHERE l.host_id = $1';
  if (status) { params.push(status); where += ` AND b.status = $${params.length}`; }
  const { limit, offset } = paginate(pg);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM bookings b JOIN listings l ON l.id = b.listing_id ${where}`, params),
    query(`SELECT b.id, b.status, b.start_ts AS "startTs", b.end_ts AS "endTs", b.amount, b.amount - b.commission AS earning,
                  l.title, su.name AS "seekerName"
           FROM bookings b JOIN listings l ON l.id = b.listing_id JOIN users su ON su.id = b.seeker_id
           ${where} ORDER BY b.start_ts DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
  ]);
  return { items: rows, meta: pageMeta(n, pg) };
}

export async function listPayouts(hostId, pg) {
  const { limit, offset } = paginate(pg);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query('SELECT count(*)::int AS n FROM payouts WHERE host_id = $1', [hostId]),
    query(`SELECT po.id, po.amount, po.status, po.reference, po.paid_at AS "paidAt", po.created_at AS "createdAt", l.title
           FROM payouts po JOIN bookings b ON b.id = po.booking_id JOIN listings l ON l.id = b.listing_id
           WHERE po.host_id = $1 ORDER BY po.created_at DESC LIMIT $2 OFFSET $3`, [hostId, limit, offset]),
  ]);
  return { items: rows, meta: pageMeta(n, pg) };
}
