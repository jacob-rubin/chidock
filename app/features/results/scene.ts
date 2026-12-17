import type { LatLng } from '@chidock/shared/mobile';
import { useEffect, useMemo } from 'react';
import type { EdgePadding } from 'react-native-maps';
import { LegKind, SelectionWarning, type Trip, type TripLeg } from '@/lib/api/types';
import { formatDistance } from '@/lib/format';
import { CompassDirection } from '@/lib/geo/direction';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { DEFAULT_SPAN_METERS } from '@/components/map/MapCanvas';
import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  RouteState,
  RouteStyle,
  useMapScene,
  type SceneCamera,
  type SceneMarker,
  type SceneRoute,
} from '@/components/map/scene';
import { usePublishedScene } from '@/components/map/usePublishedScene';
import { commuteIconStyles } from '@/features/settings/CommuteRow';
import { CommuteIcon, commuteIcon } from '@/lib/storage/commuteRules';
import { IconName } from '@/components/ui/Icon';
import { ResultViewKind, type CommuteAway, type ResultView } from './view';

// Room for the top bar above and the results panel below.
const FIT_PADDING: EdgePadding = { top: 140, right: 70, bottom: 420, left: 70 };
const NO_ROUTES: SceneRoute[] = [];

const destinationIcons: Record<CommuteIcon, IconName | undefined> = {
  [CommuteIcon.Home]: IconName.Home,
  [CommuteIcon.Work]: IconName.Work,
  [CommuteIcon.Place]: undefined,
};

// The scene's commute-origin pill holds text only, so the arrow toward the rider is a glyph.
const arrows: Record<CompassDirection, string> = {
  [CompassDirection.North]: '↑',
  [CompassDirection.Northeast]: '↗',
  [CompassDirection.East]: '→',
  [CompassDirection.Southeast]: '↘',
  [CompassDirection.South]: '↓',
  [CompassDirection.Southwest]: '↙',
  [CompassDirection.West]: '←',
  [CompassDirection.Northwest]: '↖',
};

const pickupWarnings = new Set<string>([
  SelectionWarning.LowAvailabilityPickup,
  SelectionWarning.FarPickup,
]);

export function hasPickupWarning(trip: Trip): boolean {
  return trip.warnings.some((warning) => pickupWarnings.has(warning));
}

export function polylinePoints(leg: TripLeg): LatLng[] {
  return leg.polyline.map(([lat, lng]) => ({ lat, lng }));
}

export function walkRoute(leg: TripLeg, index: number, state = RouteState.Active): SceneRoute {
  return { id: `walk-${index}`, style: RouteStyle.Walk, state, points: polylinePoints(leg) };
}

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function awayLabel({ distanceMeters, direction }: CommuteAway): string {
  return `${arrows[direction]} You're ${formatDistance(distanceMeters)} ${direction}`;
}

export function destinationMarker({ destination }: JourneyRequest): SceneMarker {
  const icon = destinationIcons[commuteIcon(destination.label)];
  return {
    kind: MarkerKind.Destination,
    id: 'destination',
    at: point(destination),
    ...(icon ? { icon } : {}),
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
    icon: commuteIconStyles[commuteIcon(origin.label)].icon,
    ...(label ? { label } : {}),
  };
}

function stationMarkers(trip: Trip): SceneMarker[] {
  const { pickup, dropoff } = trip;
  const markers: SceneMarker[] = [];
  if (pickup) {
    markers.push(
      hasPickupWarning(trip)
        ? {
            kind: MarkerKind.NearbyStation,
            id: pickup.id,
            at: point(pickup),
            count: pickup.bikes,
            tone: MarkerTone.Low,
          }
        : { kind: MarkerKind.Pickup, id: pickup.id, at: point(pickup), count: pickup.bikes },
    );
  }
  if (dropoff) {
    markers.push({
      kind: MarkerKind.Dropoff,
      id: dropoff.id,
      at: point(dropoff),
      count: dropoff.docks,
    });
  }
  return markers;
}

function markersFor(
  request: JourneyRequest,
  trip: Trip | null,
  kind: ResultViewKind | null,
  label: string | undefined,
): SceneMarker[] {
  const origin = originMarker(request, label);
  const outside =
    kind === ResultViewKind.DestinationOutside || kind === ResultViewKind.OriginOutside;
  return [
    ...(trip ? stationMarkers(trip) : []),
    ...(outside ? [] : [destinationMarker(request)]),
    ...(origin ? [origin] : []),
  ];
}

function routesFor(trip: Trip | null, kind: ResultViewKind | null): SceneRoute[] {
  const first = trip?.legs[0];
  const walkFirst =
    first?.kind === LegKind.Walk &&
    (kind === ResultViewKind.Warning || kind === ResultViewKind.WalkInstead);
  return walkFirst ? [walkRoute(first, 0)] : NO_ROUTES;
}

function cameraFor(
  request: JourneyRequest,
  trip: Trip | null,
  kind: ResultViewKind | null,
): SceneCamera {
  const fit = (points: LatLng[]): SceneCamera => ({
    kind: CameraKind.Fit,
    points: points.map(point),
    padding: FIT_PADDING,
  });
  switch (kind) {
    case ResultViewKind.DestinationOutside:
    case ResultViewKind.OriginOutside:
      return {
        kind: CameraKind.Center,
        at: point(request.origin),
        spanMeters: DEFAULT_SPAN_METERS,
      };
    case ResultViewKind.WalkInstead:
      return fit([...(trip?.legs.flatMap(polylinePoints) ?? []), request.destination]);
    case ResultViewKind.Ready:
    case ResultViewKind.Warning: {
      const stations: LatLng[] = [trip?.pickup, trip?.dropoff].filter((at) => !!at);
      return fit([request.origin, ...stations, request.destination]);
    }
    case null:
      return fit([request.origin, request.destination]);
  }
}

export interface ResultsSceneInput {
  request: JourneyRequest;
  trip: Trip | null;
  view: ResultView | null;
  dimmed: boolean;
}

export function useResultsScene({ request, trip, view, dimmed }: ResultsSceneInput): void {
  const kind = view?.kind ?? null;
  const label = view?.commuteAway ? awayLabel(view.commuteAway) : undefined;

  const markers = useMemo(
    () => (dimmed ? [] : markersFor(request, trip, kind, label)),
    [dimmed, request, trip, kind, label],
  );
  const routes = useMemo(() => (dimmed ? NO_ROUTES : routesFor(trip, kind)), [dimmed, trip, kind]);
  usePublishedScene({ markers, routes, dimmed });

  const camera = useMemo(() => cameraFor(request, trip, kind), [request, trip, kind]);
  useEffect(() => {
    useMapScene.getState().setScene({ camera });
  }, [camera]);
}
