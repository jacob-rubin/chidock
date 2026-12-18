import { haversineMeters } from '@chidock/shared/mobile';
import type { Commute, SavedPlace } from '@/types/commuteTypes';

// Two saved ends with the same label this close together are one saved place.
const SAME_PLACE_METERS = 50;

/** Saved places are the distinct ends of saved commutes, in creation order. */
export function savedPlaces(commutes: readonly Commute[]): SavedPlace[] {
  const places: SavedPlace[] = [];
  for (const place of commutes.flatMap((commute) => [commute.origin, commute.destination])) {
    const label = place.label.toLowerCase();
    const seen = places.some(
      (earlier) =>
        earlier.label.toLowerCase() === label &&
        haversineMeters(earlier, place) <= SAME_PLACE_METERS,
    );
    if (!seen) {
      places.push(place);
    }
  }
  return places;
}
