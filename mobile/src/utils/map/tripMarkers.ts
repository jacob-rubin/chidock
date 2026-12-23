import type { LatLng } from '@chidock/shared/mobile';
import type { TripLeg } from '@/services/api/types';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { MarkerKind, type SceneMarker } from '@/types/mapTypes';

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function polylinePoints(leg: TripLeg): LatLng[] {
  return leg.polyline.map(([lat, lng]) => ({ lat, lng }));
}

export function destinationMarker({ destination }: JourneyRequest): SceneMarker {
  return {
    kind: MarkerKind.Destination,
    id: 'destination',
    at: point(destination),
  };
}

/** Where a commute or typed-in start begins; none when the trip starts at the rider. */
export function originMarker({ origin }: JourneyRequest, label?: string): SceneMarker | null {
  if (origin.kind === OriginKind.CurrentLocation) {
    return null;
  }
  return {
    kind: MarkerKind.CommuteOrigin,
    id: 'origin',
    at: point(origin),
    ...(label ? { label } : {}),
  };
}
