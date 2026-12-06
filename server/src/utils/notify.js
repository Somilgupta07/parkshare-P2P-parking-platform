import { query } from '../config/db.js';
import { logger } from '../config/logger.js';
import { sendSms } from './sms.js';

// Fire-and-forget SMS to a user. Never throws (notifications must not break a booking).
export async function notifyUser(userId, message) {
  try {
    const { rows: [u] } = await query('SELECT phone FROM users WHERE id = $1', [userId]);
    if (u) await sendSms(u.phone, message);
  } catch (err) {
    logger.warn({ err }, 'notification failed');
  }
}
