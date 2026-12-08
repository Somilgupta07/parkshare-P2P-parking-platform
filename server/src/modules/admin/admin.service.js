import { query, withTransaction } from '../../config/db.js';
import { redis } from '../../config/redis.js';
import { ApiError } from '../../utils/ApiError.js';
import { pageMeta, paginate } from '../../utils/pagination.js';
import { notifyUser } from '../../utils/notify.js';
import { revokeAllForUser } from '../auth/auth.service.js';

// Builds "WHERE a = $1 AND b = $2" from [sql-with-?, value] pairs.
function buildWhere(conditions) {
  const params = [];
  const parts = conditions.filter(([, v]) => v !== undefined && v !== '').map(([sql, v]) => {
    params.push(sql.includes('ILIKE') ? `%${v}%` : v);
    return sql.replaceAll('?', `$${params.length}`);
  });
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

async function paged(selectSql, fromSql, conditions, pg, orderBy) {
  const { where, params } = buildWhere(conditions);
  const { limit, offset } = paginate(pg);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n ${fromSql} ${where}`, params),
    query(`${selectSql} ${fromSql} ${where} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]),
  ]);
  return { items: rows, meta: pageMeta(n, pg) };
}

const audit = (client, adminId, action, entity, entityId, meta = {}) =>
  client.query('INSERT INTO admin_audit_logs (admin_id, action, entity, entity_id, meta) VALUES ($1,$2,$3,$4,$5)',
    [adminId, action, entity, entityId, meta]);

export async function stats() {
  const [users, listings, bookings, revenue, kycPending] = await Promise.all([
    query(`SELECT count(*)::int total, count(*) FILTER (WHERE 'host' = ANY(roles))::int hosts,
                  count(*) FILTER (WHERE status = 'blocked')::int blocked FROM users`),
    query(`SELECT status, count(*)::int n FROM listings GROUP BY status`),
    query(`SELECT status, count(*)::int n FROM bookings GROUP BY status`),
    query(`SELECT COALESCE(sum(amount), 0) total FROM payments WHERE status = 'captured'`),
    query(`SELECT count(*)::int AS n FROM kyc_submissions WHERE status = 'pending'`),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r.status, r.n]));
  return { users: users.rows[0], listings: toMap(listings.rows), bookings: toMap(bookings.rows), revenue: revenue.rows[0].total, kycPending: kycPending.rows[0].n };
}

export const listUsers = ({ search, role, status, ...pg }) =>
  paged(
    'SELECT id, phone, email, name, roles, status, kyc_status AS "kycStatus", created_at AS "createdAt"',
    'FROM users',
    [['(name ILIKE ? OR phone ILIKE ? OR email ILIKE ?)', search], ['? = ANY(roles)', role], ['status = ?', status]],
    pg, 'created_at DESC',
  );

export async function setUserStatus(adminId, userId, status) {
  if (adminId === userId) throw ApiError.badRequest('You cannot change your own status');
  const user = await withTransaction(async (client) => {
    const { rows: [u] } = await client.query('UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status', [userId, status]);
    if (!u) throw ApiError.notFound('User not found');
    await audit(client, adminId, `user.${status}`, 'user', userId);
    return u;
  });
  if (status === 'blocked') {
    await redis.set(`blocked:${userId}`, '1');
    await revokeAllForUser(userId);
  } else {
    await redis.del(`blocked:${userId}`);
  }
  return user;
}

export const listListings = ({ status, search, ...pg }) =>
  paged(
    `SELECT l.id, l.title, l.address, l.status, l.price_hour AS "priceHour", l.price_day AS "priceDay",
            l.amenities, l.rejection_reason AS "rejectionReason", l.created_at AS "createdAt",
            ST_Y(l.location::geometry) AS lat, ST_X(l.location::geometry) AS lng,
            u.name AS "hostName", u.phone AS "hostPhone", u.kyc_status AS "hostKyc"`,
    'FROM listings l JOIN users u ON u.id = l.host_id',
    [['l.status = ?', status], ['(l.title ILIKE ? OR l.address ILIKE ?)', search]],
    pg, 'l.created_at DESC',
  );

export async function setListingStatus(adminId, listingId, { status, reason }) {
  return withTransaction(async (client) => {
    if (status === 'approved') {
      const { rows: [h] } = await client.query(
        'SELECT u.kyc_status FROM listings l JOIN users u ON u.id = l.host_id WHERE l.id = $1', [listingId]);
      if (!h) throw ApiError.notFound('Listing not found');
      if (h.kyc_status !== 'verified') throw ApiError.badRequest("Verify the host's ID proof before approving this listing", { code: 'HOST_NOT_VERIFIED' });
    }
    const { rows: [l] } = await client.query(
      `UPDATE listings SET status = $2, rejection_reason = $3 WHERE id = $1 RETURNING id, title, status, rejection_reason AS "rejectionReason"`,
      [listingId, status, status === 'rejected' ? reason : null],
    );
    if (!l) throw ApiError.notFound('Listing not found');
    await audit(client, adminId, `listing.${status}`, 'listing', listingId, { reason });
    return l;
  });
}

export const listBookings = ({ status, ...pg }) =>
  paged(
    `SELECT b.id, b.status, b.amount, b.commission, b.start_ts AS "startTs", b.end_ts AS "endTs",
            l.title AS "listingTitle", u.name AS "seekerName", u.phone AS "seekerPhone"`,
    'FROM bookings b JOIN listings l ON l.id = b.listing_id JOIN users u ON u.id = b.seeker_id',
    [['b.status = ?', status]],
    pg, 'b.created_at DESC',
  );

export const listPayouts = ({ status, ...pg }) =>
  paged(
    `SELECT po.id, po.amount, po.status, po.reference, po.paid_at AS "paidAt", po.created_at AS "createdAt",
            u.name AS "hostName", u.phone AS "hostPhone", u.kyc_status AS "hostKyc", l.title AS "listingTitle", b.end_ts AS "endTs"`,
    'FROM payouts po JOIN users u ON u.id = po.host_id JOIN bookings b ON b.id = po.booking_id JOIN listings l ON l.id = b.listing_id',
    [['po.status = ?', status]],
    pg, 'po.created_at DESC',
  );

const NEXT = { pending: ['processing', 'paid', 'failed'], processing: ['paid', 'failed'], failed: [], paid: [] };

// Admin records that money was transferred to the host (bank/UPI transfer done outside the app).
export async function setPayoutStatus(adminId, payoutId, { status, reference }) {
  const result = await withTransaction(async (client) => {
    const { rows: [po] } = await client.query('SELECT * FROM payouts WHERE id = $1 FOR UPDATE', [payoutId]);
    if (!po) throw ApiError.notFound('Payout not found');
    if (!NEXT[po.status].includes(status)) throw ApiError.badRequest(`Cannot change a ${po.status} payout to ${status}`);
    const { rows: [u] } = await client.query(
      `UPDATE payouts SET status = $2, reference = COALESCE($3, reference), paid_at = CASE WHEN $2 = 'paid' THEN now() ELSE paid_at END
       WHERE id = $1 RETURNING id, host_id AS "hostId", amount, status, reference, paid_at AS "paidAt"`,
      [payoutId, status, reference ?? null]);
    await audit(client, adminId, `payout.${status}`, 'payout', payoutId, { reference });
    return u;
  });
  if (status === 'paid') notifyUser(result.hostId, `ParkShare: payout of Rs ${result.amount} has been sent to you.`);
  return result;
}

// ---- Host ID verification (KYC) ---------------------------------------------------------------
export const listKyc = ({ status, ...pg }) =>
  paged(
    `SELECT s.id, s.user_id AS "userId", s.doc_type AS "docType", s.id_last4 AS "idLast4", s.full_name AS "fullName",
            s.mime, s.size, s.status, s.rejection_reason AS "rejectionReason", s.created_at AS "submittedAt",
            u.name AS "userName", u.phone AS "userPhone"`,
    'FROM kyc_submissions s JOIN users u ON u.id = s.user_id',
    [['s.status = ?', status]],
    pg, 's.created_at DESC',
  );

// Returns the private document. Every view is written to the audit log.
export async function getKycDocument(adminId, id) {
  const { rows: [d] } = await query('SELECT mime, data, user_id FROM kyc_submissions WHERE id = $1', [id]);
  if (!d) throw ApiError.notFound('Document not found');
  await query(`INSERT INTO admin_audit_logs (admin_id, action, entity, entity_id, meta) VALUES ($1, 'kyc.viewed', 'kyc', $2, $3)`,
    [adminId, id, { userId: d.user_id }]);
  return d;
}

export async function reviewKyc(adminId, id, { status, reason }) {
  const r = await withTransaction(async (client) => {
    const { rows: [s] } = await client.query('SELECT id, user_id, status FROM kyc_submissions WHERE id = $1 FOR UPDATE', [id]);
    if (!s) throw ApiError.notFound('Submission not found');
    if (s.status !== 'pending') throw ApiError.badRequest(`This submission is already ${s.status}`);
    await client.query(
      `UPDATE kyc_submissions SET status = $2, rejection_reason = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1`,
      [id, status, status === 'rejected' ? reason : null, adminId]);
    await client.query('UPDATE users SET kyc_status = $2 WHERE id = $1', [s.user_id, status === 'approved' ? 'verified' : 'rejected']);
    await audit(client, adminId, `kyc.${status}`, 'kyc', id, { userId: s.user_id, reason });
    return { id, userId: s.user_id, status };
  });
  notifyUser(r.userId, status === 'approved'
    ? 'ParkShare: your ID has been verified. Your listings can now go live.'
    : `ParkShare: your ID was rejected (${reason}). Please upload it again.`);
  return r;
}
