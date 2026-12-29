import type { Commute, NewCommute } from '@/types/commuteTypes';
import { OriginKind } from '@/types/journeyTypes';
import type { SavedPlace } from '@/types/savedPlace';

function savedPlace({ detail, lat, lng, applePlaceId }: SavedPlace, label: string): SavedPlace {
  return { ...(applePlaceId && { applePlaceId }), label, detail, lat, lng };
}

export function buildCommute(
  { name, origin, destination }: NewCommute,
  id: string,
  createdAt: Date,
): Commute {
  const start =
    origin.kind === OriginKind.CurrentLocation || !origin.label ? 'Start' : origin.label;
  return {
    id,
    name: name.trim(),
    origin: savedPlace(origin, start),
    destination: savedPlace(destination, destination.label || 'Destination'),
    createdAt: createdAt.toISOString(),
  };
}
