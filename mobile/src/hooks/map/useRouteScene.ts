import type { LatLng } from '@chidock/shared/mobile';
import { useMemo } from 'react';
import type { EdgePadding } from 'react-native-maps';
import { usePublishedScene } from './usePublishedScene';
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
import { layout } from '@/theme/layout';
import { destinationMarker, originMarker, polylinePoints } from '@/utils/map/tripMarkers';

// Room for the top bar. MapCanvas already keeps the map's bottom edge above the panel.
const FIT_PADDING: EdgePadding = {
  top: 140,
  right: 70,
  bottom: layout.fitGapAbovePanel,
  left: 70,
};

const routeStyles: Record<LegKind, RouteStyle> = {
  [LegKind.Walk]: RouteStyle.Walk,
  [LegKind.Ride]: RouteStyle.Ride,
};

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

function routesFor(trip: Trip): SceneRoute[] {
  return trip.legs.map((leg, index) => ({
    id: `${leg.kind}-${index}`,
    style: routeStyles[leg.kind as LegKind],
    state: RouteState.Active,
    points: polylinePoints(leg),
    label: formatMinutes(leg.durationSeconds),
  }));
}

/** The scene has no small stop rings, so the stations show as pins without counts. */
function markersFor(trip: Trip, request: JourneyRequest): SceneMarker[] {
  const markers: SceneMarker[] = [];
  if (trip.pickup) {
    markers.push({ kind: MarkerKind.Pickup, id: trip.pickup.id, at: point(trip.pickup) });
  }
  if (trip.dropoff) {
    markers.push({ kind: MarkerKind.Dropoff, id: trip.dropoff.id, at: point(trip.dropoff) });
  }
  markers.push(destinationMarker(request));
  const origin = originMarker(request);
  if (origin) {
    markers.push(origin);
  }
  return markers;
}

function cameraFor(trip: Trip): SceneCamera {
  return { kind: CameraKind.Fit, points: trip.legs.flatMap(polylinePoints), padding: FIT_PADDING };
}

export function useRouteScene(trip: Trip, request: JourneyRequest): void {
  const routes = useMemo(() => routesFor(trip), [trip]);
  const markers = useMemo(() => markersFor(trip, request), [trip, request]);
  const camera = useMemo(() => cameraFor(trip), [trip]);
  usePublishedScene({ markers, routes, camera, dimmed: false });
}
