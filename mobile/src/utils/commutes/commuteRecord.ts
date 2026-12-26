import type { Commute, NewCommute } from '@/types/commuteTypes';
import { OriginKind } from '@/types/journeyTypes';
import { SavedPlaceKind, type SavedPlace } from '@/types/savedPlace';

function toSavedPlace({ id, typed, kind, lat, lng }: NewCommute['origin']): SavedPlace | null {
  // The phone measured this location itself, so Apple's limits on its map data don't apply.
  if (kind === OriginKind.CurrentLocation) return { kind: SavedPlaceKind.OwnLocation, lat, lng };
  if (id) return { kind: SavedPlaceKind.PlaceId, id };
  return typed ? { kind: SavedPlaceKind.TypedAddress, text: typed } : null;
}

/** Null when a place has nothing the phone may keep. */
export function buildCommute(
  { name, origin, destination }: NewCommute,
  id: string,
  createdAt: Date,
): Commute | null {
  const savedOrigin = toSavedPlace(origin);
  const savedDestination = toSavedPlace(destination);
  if (!savedOrigin || !savedDestination) return null;
  return {
    id,
    name: name.trim(),
    origin: savedOrigin,
    destination: savedDestination,
    createdAt: createdAt.toISOString(),
  };
}
