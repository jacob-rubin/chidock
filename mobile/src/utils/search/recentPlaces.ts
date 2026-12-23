import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { MAX_RECENT_PLACES } from '@/constants/recentLimits';
import type { SavedPlace } from '@/types/commuteTypes';

// Two places with the same label this close together are one place.
const SAME_PLACE_METERS = 50;

type LabeledPoint = LatLng & Pick<SavedPlace, 'label'>;

export function isSamePlace(a: LabeledPoint, b: LabeledPoint): boolean {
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
