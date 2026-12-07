import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { randomToken } from '../../utils/crypto.js';

// Photos go to Cloudinary when CLOUDINARY_* is set (production), otherwise to the local ./uploads folder (dev).
export const uploadDir = path.resolve('uploads');
if (!env.cloudinaryEnabled) fs.mkdirSync(uploadDir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const storage = env.cloudinaryEnabled
  ? multer.memoryStorage()
  : multer.diskStorage({ destination: uploadDir, filename: (req, file, cb) => cb(null, `${randomToken(12)}${EXT[file.mimetype]}`) });

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(ApiError.badRequest('Only JPG, PNG or WebP images are allowed'))),
});

async function uploadToCloudinary(file) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'parkshare';
  const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`).digest('hex');
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || 'Cloudinary upload failed');
  return data.secure_url;
}

const router = Router();
router.post('/', authenticate, authorize('host'), upload.array('photos', 8), asyncHandler(async (req, res) => {
  if (!req.files?.length) throw ApiError.badRequest('No files uploaded (field name: photos)');
  const urls = env.cloudinaryEnabled
    ? await Promise.all(req.files.map(uploadToCloudinary))
    : req.files.map((f) => `/api/uploads/${f.filename}`);
  res.status(201).json({ success: true, data: urls });
}));

export default router;
