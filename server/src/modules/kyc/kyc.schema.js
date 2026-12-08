import { z } from 'zod';

export const DOC_TYPES = ['aadhaar', 'pan', 'driving_license', 'voter_id', 'passport'];

export const submitKycSchema = z.object({
  docType: z.enum(DOC_TYPES),
  idLast4: z.string().trim().regex(/^[A-Za-z0-9]{4}$/, 'Enter only the last 4 characters of the ID number'),
  fullName: z.string().trim().min(2).max(80),
});

export const reviewKycSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reason: z.string().trim().min(3).max(300).optional(),
}).refine((b) => b.status !== 'rejected' || b.reason, { message: 'Reason is required when rejecting', path: ['reason'] });
