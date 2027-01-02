import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { MAX_SAVED_PLACE_NAME_LENGTH } from '@/constants';
import type { SavedPlace } from '@/types/savedPlace';
import type { SavedDestination } from '@/types/savedPlaceTypes';

export const SAME_DESTINATION_METERS = 30;

export function findSavedPlace(
  savedPlaces: readonly SavedDestination[],
  target: LatLng,
): SavedDestination | undefined {
  let closest: SavedDestination | undefined;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const savedPlace of savedPlaces) {
    const distance = haversineMeters(savedPlace.place, target);
    if (distance <= SAME_DESTINATION_METERS && distance < closestDistance) {
      closest = savedPlace;
      closestDistance = distance;
    }
  }
  return closest;
}

export function destinationWithSavedName(
  destination: SavedPlace,
  savedPlaces: readonly SavedDestination[],
): SavedPlace {
  const match = findSavedPlace(savedPlaces, destination);
  return match ? { ...destination, label: match.name } : destination;
}

export function buildSavedDestination(
  { label, detail, lat, lng }: SavedPlace,
  id: string,
  createdAt: Date,
): SavedDestination {
  const normalizedLabel = label.trim() || 'Saved place';
  const name = normalizedLabel.slice(0, MAX_SAVED_PLACE_NAME_LENGTH).trim() || 'Saved place';
  return {
    id,
    name,
    place: { label: normalizedLabel, detail, lat, lng },
    createdAt: createdAt.toISOString(),
  };
}
