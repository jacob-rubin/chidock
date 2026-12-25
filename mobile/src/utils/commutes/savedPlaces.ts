import type { Place } from '@/services/api/types';
import type { PlaceDetails } from '@/types/placeDetails';
import { SavedPlaceKind, type SavedPlace } from '@/types/savedPlace';
import { toPlaceDetails } from '@/utils/search/recentPlaces';

export function placeIdsOf(places: readonly SavedPlace[]): string[] {
  const ids = places.flatMap((place) => (place.kind === SavedPlaceKind.PlaceId ? [place.id] : []));
  return [...new Set(ids)];
}

/** The place's current details, or null when Apple no longer has it. */
export function restorePlace(saved: SavedPlace, found: readonly Place[]): PlaceDetails | null {
  if (saved.kind === SavedPlaceKind.OwnLocation) {
    return { label: 'Start', detail: null, lat: saved.lat, lng: saved.lng };
  }
  const place = found.find(({ id }) => id === saved.id);
  return place ? toPlaceDetails(place) : null;
}
