import { z } from 'zod';

export const savedPlaceSchema = z.object({
  label: z.string().min(1),
  detail: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
