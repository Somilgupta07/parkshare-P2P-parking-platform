// Usage: npm run make-admin -- +919876543210
// Creates the user if needed and gives them the admin role. Use this in production instead of the demo seed.
import { pool } from '../config/db.js';

const phone = process.argv[2];
if (!/^\+[1-9]\d{9,14}$/.test(phone || '')) {
  console.error('Usage: npm run make-admin -- +919876543210   (phone in E.164 format)');
  process.exit(1);
}

pool.query(
  `INSERT INTO users (phone, name, roles) VALUES ($1, 'Admin', '{admin}')
   ON CONFLICT (phone) DO UPDATE SET roles = (SELECT array_agg(DISTINCT r) FROM unnest(users.roles || '{admin}'::text[]) r)
   RETURNING phone, roles`, [phone])
  .then(({ rows: [u] }) => { console.log(`OK: ${u.phone} is now ${u.roles.join(', ')}. Log in with this phone number.`); return pool.end(); })
  .catch((e) => { console.error('Failed:', e.message); process.exit(1); });
