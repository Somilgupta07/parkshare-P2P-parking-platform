import { z } from 'zod';

const price = z.coerce.number().min(0).max(100000);
const time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use HH:MM');

const base = {
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().min(5).max(255),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  priceHour: price.optional(),
  priceDay: price.optional(),
  priceMonth: price.optional(),
  amenities: z.array(z.string().trim().min(1).max(30)).max(12).default([]),
  vehicleTypes: z.array(z.enum(['car', 'bike', 'suv', 'ev'])).min(1).default(['car']),
  photos: z.array(z.string().max(300)).max(8).default([]),
};

export const createListingSchema = z.object(base).refine((v) => v.priceHour != null || v.priceDay != null, {
  message: 'Set at least an hourly or a daily price', path: ['priceHour'],
});
export const updateListingSchema = z.object(base).partial();

export const availabilitySchema = z.object({
  rules: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), openTime: time, closeTime: time })
    .refine((r) => r.openTime < r.closeTime, 'openTime must be before closeTime')).max(21),
  blackoutDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(366).default([]),
});

export const idParam = z.object({ id: z.string().uuid() });
