import type { Place } from '@/services/api/types';
import type { PlaceDetails } from '@/types/placeDetails';
import { SavedPlaceKind, type SavedPlace } from '@/types/savedPlace';
import { toPlaceDetails } from '@/utils/search/recentPlaces';

export function placeIdsOf(places: readonly SavedPlace[]): string[] {
  const ids = places.flatMap((place) => (place.kind === SavedPlaceKind.PlaceId ? [place.id] : []));
  return [...new Set(ids)];
}

export function ownLocation({ lat, lng }: { lat: number; lng: number }): PlaceDetails {
  return { label: 'Start', detail: null, lat, lng };
}

/** Null when Apple no longer has the place. */
export function placeWithId(id: string, found: readonly Place[]): PlaceDetails | null {
  const place = found.find((candidate) => candidate.id === id);
  return place ? toPlaceDetails(place) : null;
}
