import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';
import { LegKind, type Trip } from '@/services/api/types';
import { formatMinutes } from '@/utils/format';
import type { JourneyRequest } from '@/types/journeyTypes';
import {
  CameraKind,
  MarkerKind,
  RouteState,
  RouteStyle,
  type SceneCamera,
  type SceneMarker,
  type SceneRoute,
} from '@/types/mapTypes';
import { destinationMarker, originMarker, polylinePoints } from '@/utils/map/tripMarkers';

// Room for the top bar above and the route panel below.
const FIT_PADDING: EdgePadding = { top: 140, right: 70, bottom: 400, left: 70 };

const routeStyles: Record<LegKind, RouteStyle> = {
  [LegKind.Walk]: RouteStyle.Walk,
  [LegKind.Ride]: RouteStyle.Ride,
};

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function routesFor(trip: Trip): SceneRoute[] {
  return trip.legs.map((leg, index) => ({
    id: `${leg.kind}-${index}`,
    style: routeStyles[leg.kind as LegKind],
    state: RouteState.Active,
    points: polylinePoints(leg),
    label: formatMinutes(leg.durationSeconds),
  }));
}

/** The scene has no small stop rings, so the stations show as pins without counts. */
export function markersFor(trip: Trip, request: JourneyRequest): SceneMarker[] {
  const origin = originMarker(request);
  return [
    ...(trip.pickup
      ? [{ kind: MarkerKind.Pickup, id: trip.pickup.id, at: point(trip.pickup) }]
      : []),
    ...(trip.dropoff
      ? [{ kind: MarkerKind.Dropoff, id: trip.dropoff.id, at: point(trip.dropoff) }]
      : []),
    destinationMarker(request),
    ...(origin ? [origin] : []),
  ];
}

export function cameraFor(trip: Trip): SceneCamera {
  return { kind: CameraKind.Fit, points: trip.legs.flatMap(polylinePoints), padding: FIT_PADDING };
}
