import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize, optionalAuthenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { paginationSchema } from '../../utils/pagination.js';
import * as reviews from '../reviews/reviews.service.js';
import { availabilitySchema, createListingSchema, idParam, updateListingSchema } from './listings.schema.js';
import * as svc from './listings.service.js';

const router = Router();
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

router.get('/mine', authenticate, authorize('host'), asyncHandler(async (req, res) => ok(res, await svc.listMine(req.user.id))));

router.post('/', authenticate, authorize('host'), validate({ body: createListingSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.create(req.user.id, req.body), 201)));

router.get('/:id', optionalAuthenticate, validate({ params: idParam }),
  asyncHandler(async (req, res) => ok(res, await svc.getPublic(req.params.id, req.user))));

router.get('/:id/availability', validate({ params: idParam }),
  asyncHandler(async (req, res) => ok(res, await svc.getAvailability(req.params.id))));

router.get('/:id/reviews', validate({ params: idParam, query: z.object(paginationSchema) }), asyncHandler(async (req, res) => {
  const { items, meta } = await reviews.listForListing(req.params.id, req.query);
  res.json({ success: true, data: items, meta });
}));

router.patch('/:id', authenticate, authorize('host', 'admin'), validate({ params: idParam, body: updateListingSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.update(req.params.id, req.user, req.body))));

router.patch('/:id/active', authenticate, authorize('host', 'admin'),
  validate({ params: idParam, body: z.object({ active: z.boolean() }) }),
  asyncHandler(async (req, res) => ok(res, await svc.setActive(req.params.id, req.user, req.body.active))));

router.put('/:id/availability', authenticate, authorize('host', 'admin'), validate({ params: idParam, body: availabilitySchema }),
  asyncHandler(async (req, res) => ok(res, await svc.setAvailability(req.params.id, req.user, req.body))));

export default router;
