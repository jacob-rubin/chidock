import type { LatLng } from '@chidock/shared/mobile';
import { useEffect, useMemo } from 'react';
import type { EdgePadding } from 'react-native-maps';
import { LegKind, type Trip } from '@/lib/api/types';
import { formatMinutes } from '@/lib/format';
import type { JourneyRequest } from '@/lib/journey/journey';
import {
  CameraKind,
  MarkerKind,
  RouteState,
  RouteStyle,
  useMapScene,
  type SceneMarker,
  type SceneRoute,
} from '@/components/map/scene';
import { usePublishedScene } from '@/components/map/usePublishedScene';
import { destinationMarker, originMarker, polylinePoints } from '@/components/map/tripMarkers';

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
function markersFor(trip: Trip, request: JourneyRequest): SceneMarker[] {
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

export function useRouteScene(trip: Trip, request: JourneyRequest): void {
  const routes = useMemo(() => routesFor(trip), [trip]);
  const markers = useMemo(() => markersFor(trip, request), [trip, request]);
  usePublishedScene({ markers, routes, dimmed: false });

  useEffect(() => {
    useMapScene.getState().setScene({
      camera: {
        kind: CameraKind.Fit,
        points: trip.legs.flatMap(polylinePoints),
        padding: FIT_PADDING,
      },
    });
  }, [trip]);
}
