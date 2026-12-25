import type { LatLng } from '@chidock/shared/mobile';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EdgePadding } from 'react-native-maps';
import { LegKind } from '@/services/api/types';
import { TripPhase, type ActiveTrip } from '@/types/trip/tripTypes';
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
import { destinationMarker, polylinePoints } from '@/utils/map/tripMarkers';
import { usePublishedScene } from './usePublishedScene';

const FOLLOW_SPAN_METERS = 600;
const CAMERA_INTERVAL_MS = 2_000;
// Room for the maneuver banner. MapCanvas already keeps the map's bottom edge above the panel.
const bottom = layout.fitGapAbovePanel;
const TRIP_PADDING: EdgePadding = { top: 160, right: 60, bottom, left: 60 };
const ARRIVAL_PADDING: EdgePadding = { top: 120, right: 70, bottom, left: 70 };

const legIndex: Record<TripPhase, number> = {
  [TripPhase.WalkToPickup]: 0,
  [TripPhase.Ride]: 1,
  [TripPhase.WalkToDestination]: 2,
  [TripPhase.Arrived]: 3,
};

const routeStyles: Record<LegKind, RouteStyle> = {
  [LegKind.Walk]: RouteStyle.Walk,
  [LegKind.Ride]: RouteStyle.Ride,
};

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

function routesFor(trip: ActiveTrip): SceneRoute[] {
  const current = legIndex[trip.phase];
  return trip.legs.map((leg, index) => ({
    id: `${leg.kind}-${index}`,
    style: routeStyles[leg.kind as LegKind],
    state:
      index < current
        ? RouteState.Completed
        : index === current
          ? RouteState.Active
          : RouteState.Upcoming,
    points: polylinePoints(leg),
  }));
}

/** Moves the camera to the rider at most every 2 s so the map does not jitter. */
function useFollowCamera(position: LatLng | null): LatLng | null {
  const [cameraAt, setCameraAt] = useState<LatLng | null>(null);
  const lastMove = useRef(0);

  useEffect(() => {
    if (!position) {
      return;
    }
    const wait = Math.max(0, lastMove.current + CAMERA_INTERVAL_MS - Date.now());
    const timer = setTimeout(() => {
      lastMove.current = Date.now();
      setCameraAt(position);
    }, wait);
    return () => clearTimeout(timer);
  }, [position]);

  return cameraAt;
}

export function useTripScene(trip: ActiveTrip, position: LatLng | null): void {
  const routes = useMemo(() => routesFor(trip), [trip]);
  const markers = useMemo<SceneMarker[]>(
    () => [
      { kind: MarkerKind.Pickup, id: trip.pickup.id, at: point(trip.pickup) },
      { kind: MarkerKind.Dropoff, id: trip.dropoff.id, at: point(trip.dropoff) },
      destinationMarker(trip.request),
    ],
    [trip.pickup, trip.dropoff, trip.request],
  );
  const cameraAt = useFollowCamera(position);
  const currentLeg = trip.legs[Math.min(legIndex[trip.phase], 2)];
  const camera = useMemo<SceneCamera | null>(
    () =>
      cameraAt
        ? { kind: CameraKind.Center, at: cameraAt, spanMeters: FOLLOW_SPAN_METERS }
        : currentLeg
          ? { kind: CameraKind.Fit, points: polylinePoints(currentLeg), padding: TRIP_PADDING }
          : null,
    [cameraAt, currentLeg],
  );
  usePublishedScene({ markers, routes, camera, dimmed: false });
}

/** The finished route, faded, ending at the destination. */
export function useArrivalScene(trip: ActiveTrip): void {
  const routes = useMemo(() => routesFor(trip), [trip]);
  const markers = useMemo(() => [destinationMarker(trip.request)], [trip.request]);
  const camera = useMemo<SceneCamera>(
    () => ({
      kind: CameraKind.Fit,
      points: trip.legs.flatMap(polylinePoints),
      padding: ARRIVAL_PADDING,
    }),
    [trip.legs],
  );
  usePublishedScene({ markers, routes, camera, dimmed: false });
}
