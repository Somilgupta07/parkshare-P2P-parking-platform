import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { pageMeta, paginate } from '../../utils/pagination.js';

export async function listForListing(listingId, pg) {
  const { limit, offset } = paginate(pg);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query('SELECT count(*)::int AS n FROM reviews WHERE listing_id = $1', [listingId]),
    query(`SELECT r.id, r.rating, r.comment, r.created_at AS "createdAt", u.name AS "seekerName"
           FROM reviews r JOIN users u ON u.id = r.seeker_id WHERE r.listing_id = $1
           ORDER BY r.created_at DESC LIMIT $2 OFFSET $3`, [listingId, limit, offset]),
  ]);
  return { items: rows, meta: pageMeta(n, pg) };
}

export async function create(user, bookingId, { rating, comment }) {
  return withTransaction(async (c) => {
    const { rows: [b] } = await c.query('SELECT id, listing_id, seeker_id, status FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);
    if (!b || b.seeker_id !== user.id) throw ApiError.notFound('Booking not found');
    if (b.status !== 'COMPLETED') throw ApiError.badRequest('You can review a booking after it is completed');
    const { rows: [review] } = await c.query(
      `INSERT INTO reviews (booking_id, listing_id, seeker_id, rating, comment) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (booking_id) DO NOTHING RETURNING id, rating, comment`,
      [bookingId, b.listing_id, user.id, rating, comment ?? null],
    );
    if (!review) throw ApiError.conflict('You already reviewed this booking');
    await c.query(
      `UPDATE listings SET
         avg_rating = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE listing_id = $1), 0),
         review_count = (SELECT count(*) FROM reviews WHERE listing_id = $1)
       WHERE id = $1`, [b.listing_id]);
    return review;
  });
}
