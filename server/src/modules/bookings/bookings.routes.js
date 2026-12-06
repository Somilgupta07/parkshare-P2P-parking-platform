import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as reviews from '../reviews/reviews.service.js';
import { createBookingSchema, idParam, reviewSchema } from './bookings.schema.js';
import * as svc from './bookings.service.js';

const router = Router();
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
router.use(authenticate);

router.post('/', validate({ body: createBookingSchema }), asyncHandler(async (req, res) => ok(res, await svc.createBooking(req.user, req.body), 201)));
router.get('/mine', asyncHandler(async (req, res) => ok(res, await svc.listMine(req.user))));
router.get('/:id', validate({ params: idParam }), asyncHandler(async (req, res) => ok(res, await svc.getBooking(req.params.id, req.user))));
router.post('/:id/cancel', validate({ params: idParam }), asyncHandler(async (req, res) => ok(res, await svc.cancelBooking(req.user, req.params.id))));
router.post('/:id/review', validate({ params: idParam, body: reviewSchema }),
  asyncHandler(async (req, res) => ok(res, await reviews.create(req.user, req.params.id, req.body), 201)));

export default router;
