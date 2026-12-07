import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { paginationSchema } from '../../utils/pagination.js';
import { checkinSchema, idParam } from '../bookings/bookings.schema.js';
import * as bookings from '../bookings/bookings.service.js';
import * as host from './host.service.js';

const router = Router();
const ok = (res, data) => res.json({ success: true, data });
router.use(authenticate, authorize('host'));

router.get('/dashboard', asyncHandler(async (req, res) => ok(res, await host.dashboard(req.user.id))));

router.get('/bookings', validate({ query: z.object({
  ...paginationSchema, status: z.enum(['PENDING', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'EXPIRED']).optional(),
}) }), asyncHandler(async (req, res) => {
  const { items, meta } = await host.listBookings(req.user.id, req.query);
  res.json({ success: true, data: items, meta });
}));

router.get('/payouts', validate({ query: z.object(paginationSchema) }), asyncHandler(async (req, res) => {
  const { items, meta } = await host.listPayouts(req.user.id, req.query);
  res.json({ success: true, data: items, meta });
}));

router.post('/checkin', validate({ body: checkinSchema }), asyncHandler(async (req, res) => ok(res, await bookings.checkIn(req.user, req.body.token))));
router.post('/bookings/:id/complete', validate({ params: idParam }), asyncHandler(async (req, res) => ok(res, await bookings.completeBooking(req.user, req.params.id))));

export default router;
