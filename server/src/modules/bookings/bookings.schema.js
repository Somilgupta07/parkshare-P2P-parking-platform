import { z } from 'zod';

export const createBookingSchema = z.object({
  listingId: z.string().uuid(),
  start: z.coerce.date(),
  end: z.coerce.date(),
}).refine((b) => b.end > b.start, { message: 'end must be after start', path: ['end'] });

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

export const checkinSchema = z.object({ token: z.string().trim().min(10).max(200) });
export const idParam = z.object({ id: z.string().uuid() });
