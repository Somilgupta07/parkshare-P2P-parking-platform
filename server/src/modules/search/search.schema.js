import { z } from 'zod';
import { paginationSchema } from '../../utils/pagination.js';

export const searchSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(0.1).max(50).default(5),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  vehicle: z.enum(['car', 'bike', 'suv', 'ev']).optional(),
  amenities: z.string().optional().transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8) : [])),
  start: z.coerce.date().optional(),
  end: z.coerce.date().optional(),
  sort: z.enum(['distance', 'price', 'rating']).default('distance'),
  ...paginationSchema,
}).refine((q) => (q.start && q.end) || (!q.start && !q.end), { message: 'Provide both start and end', path: ['end'] })
  .refine((q) => !q.start || q.end > q.start, { message: 'end must be after start', path: ['end'] });
