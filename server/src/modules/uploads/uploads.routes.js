import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { authenticate, authorize } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { randomToken } from '../../utils/crypto.js';

// Local disk storage for the MVP. In production swap this for Cloudinary / S3 (return the hosted URLs instead).
export const uploadDir = path.resolve('uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => cb(null, `${randomToken(12)}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(ApiError.badRequest('Only JPG, PNG or WebP images are allowed'))),
});

const router = Router();
router.post('/', authenticate, authorize('host'), upload.array('photos', 8), (req, res) => {
  if (!req.files?.length) throw ApiError.badRequest('No files uploaded (field name: photos)');
  res.status(201).json({ success: true, data: req.files.map((f) => `/api/uploads/${f.filename}`) });
});

export default router;
