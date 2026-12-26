import { haversineMeters } from '@chidock/shared/mobile';
import { MAX_RECENT_PLACES } from '@/constants';
import type { Place } from '@/services/api/types';
import type { PlaceDetails } from '@/types/placeDetails';

// Two places with the same label this close together are one place.
const SAME_PLACE_METERS = 50;

export function toPlaceDetails({ id, name, address, lat, lng }: Place): PlaceDetails {
  return { ...(id ? { id } : {}), label: name, detail: address, lat, lng };
}

export function filterRecentPlaces(places: readonly PlaceDetails[], query: string): PlaceDetails[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return [...places];
  }
  return places.filter(
    ({ label, detail }) =>
      label.toLowerCase().includes(normalizedQuery) ||
      (detail?.toLowerCase().includes(normalizedQuery) ?? false),
  );
}

/** Apple can give one place several IDs, so the name and distance count too. */
export function isSamePlace(a: PlaceDetails, b: PlaceDetails): boolean {
  return (
    (a.id !== undefined && a.id === b.id) ||
    (a.label.toLowerCase() === b.label.toLowerCase() && haversineMeters(a, b) <= SAME_PLACE_METERS)
  );
}

/** Newest first, without repeats, up to the limit. */
export function withRecentId(ids: readonly string[], id: string): string[] {
  return [id, ...ids.filter((other) => other !== id)].slice(0, MAX_RECENT_PLACES);
}

export function excludeRecentPlaces(
  results: readonly PlaceDetails[],
  recent: readonly PlaceDetails[],
) {
  return results.filter((result) => !recent.some((place) => isSamePlace(place, result)));
}
