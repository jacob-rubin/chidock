import { z } from 'zod';
import type { LatLng } from '@chidock/shared/mobile';

export interface SavedPlace extends LatLng {
  label: string;
  detail: string | null;
}

export const savedPlaceSchema = z.object({
  label: z.string().min(1),
  detail: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
}) satisfies z.ZodType<SavedPlace>;
