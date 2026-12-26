import { haversineMeters } from '@chidock/shared/mobile';
import { MAX_RECENT_PLACES } from '@/constants';
import type { Place } from '@/services/api/types';
import type { SavedPlace } from '@/types/savedPlace';

// Two places with the same label this close together are one place.
const SAME_PLACE_METERS = 50;

export function toSavedPlace({ name, address, lat, lng, applePlaceId }: Place): SavedPlace {
  return { ...(applePlaceId && { applePlaceId }), label: name, detail: address, lat, lng };
}

export function filterRecentPlaces(places: readonly SavedPlace[], query: string): SavedPlace[] {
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

function isSamePlace(a: SavedPlace, b: SavedPlace): boolean {
  return (
    a.label.toLowerCase() === b.label.toLowerCase() && haversineMeters(a, b) <= SAME_PLACE_METERS
  );
}

export function withoutPlace(places: readonly SavedPlace[], place: SavedPlace): SavedPlace[] {
  return places.filter((other) => !isSamePlace(other, place));
}

/** Newest first, without repeats, up to the limit. */
export function withRecentPlace(places: readonly SavedPlace[], place: SavedPlace): SavedPlace[] {
  return [place, ...withoutPlace(places, place)].slice(0, MAX_RECENT_PLACES);
}

export function excludeRecentPlaces(results: readonly SavedPlace[], recent: readonly SavedPlace[]) {
  return results.filter((result) => !recent.some((place) => isSamePlace(place, result)));
}
