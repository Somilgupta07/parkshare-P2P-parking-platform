import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { searchSchema } from './search.schema.js';
import { search } from './search.service.js';

const router = Router();

router.get('/', validate({ query: searchSchema }), asyncHandler(async (req, res) => {
  const { items, meta } = await search(req.query);
  res.json({ success: true, data: items, meta });
}));

export default router;
