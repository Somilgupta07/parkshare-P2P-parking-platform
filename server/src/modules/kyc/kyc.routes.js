import { Router } from 'express';
import multer from 'multer';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { submitKycSchema } from './kyc.schema.js';
import * as kyc from './kyc.service.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const upload = multer({
  storage: multer.memoryStorage(), // kept in memory, then stored privately in the database
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(ApiError.badRequest('Only JPG, PNG, WebP or PDF files are allowed'))),
});

const router = Router();
router.use(authenticate, authorize('host'));

router.get('/me', asyncHandler(async (req, res) => res.json({ success: true, data: await kyc.getMine(req.user.id) })));

router.post('/', upload.single('document'), validate({ body: submitKycSchema }),
  asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await kyc.submit(req.user, req.body, req.file) })));

export default router;
