import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { sniffMime } from './kyc.files.js';

export async function submit(user, body, file) {
  if (!file) throw ApiError.badRequest('Upload a photo or PDF of your ID (field name: document)');
  const mime = sniffMime(file.buffer);
  if (!mime) throw ApiError.badRequest('The file must be a JPG, PNG, WebP or PDF');

  await withTransaction(async (c) => {
    const { rows: [u] } = await c.query('SELECT kyc_status FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    if (u.kyc_status === 'verified') throw ApiError.conflict('Your ID is already verified');
    if (u.kyc_status === 'pending') throw ApiError.conflict('Your ID is already under review');
    await c.query(
      `INSERT INTO kyc_submissions (user_id, doc_type, id_last4, full_name, file_name, mime, size, data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [user.id, body.docType, body.idLast4.toUpperCase(), body.fullName, (file.originalname || '').slice(0, 120), mime, file.size, file.buffer],
    );
    await c.query(`UPDATE users SET kyc_status = 'pending' WHERE id = $1`, [user.id]);
  });
  return getMine(user.id);
}

// Status of the logged-in user's ID verification (never returns the document itself).
export async function getMine(userId) {
  const { rows: [r] } = await query(
    `SELECT u.kyc_status AS status, s.id, s.doc_type AS "docType", s.id_last4 AS "idLast4", s.full_name AS "fullName",
            s.rejection_reason AS "rejectionReason", s.created_at AS "submittedAt"
     FROM users u
     LEFT JOIN LATERAL (SELECT * FROM kyc_submissions WHERE user_id = u.id ORDER BY created_at DESC LIMIT 1) s ON true
     WHERE u.id = $1`, [userId]);
  return { status: r.status, submission: r.id ? { id: r.id, docType: r.docType, idLast4: r.idLast4, fullName: r.fullName, rejectionReason: r.rejectionReason, submittedAt: r.submittedAt } : null };
}
