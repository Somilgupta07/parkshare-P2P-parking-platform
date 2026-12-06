import { logger } from '../config/logger.js';
import { redis } from '../config/redis.js';
import { expireStale } from '../modules/bookings/bookings.service.js';

// Every minute: expire unpaid bookings (10 min hold) and auto-complete finished check-ins.
// The Redis lock makes it safe to run several API instances.
export function startJobs() {
  const tick = async () => {
    try {
      if (!(await redis.set('job:tick', '1', 'EX', 55, 'NX'))) return;
      const r = await expireStale();
      if (r.expired || r.completed) logger.info(r, 'booking housekeeping');
    } catch (err) {
      logger.error({ err }, 'job failed');
    }
  };
  tick();
  return setInterval(tick, 60 * 1000).unref();
}
