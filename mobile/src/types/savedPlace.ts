import { z } from 'zod';

export enum SavedPlaceKind {
  PlaceId = 'place_id',
  OwnLocation = 'own_location',
}

/** What the phone may keep about a place: Apple's Place ID, or a location from the phone itself. */
export const savedPlaceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(SavedPlaceKind.PlaceId), id: z.string().min(1) }),
  z.object({
    kind: z.literal(SavedPlaceKind.OwnLocation),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
]);

export type SavedPlace = z.infer<typeof savedPlaceSchema>;
