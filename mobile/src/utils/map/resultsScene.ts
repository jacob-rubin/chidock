import type { LatLng } from '@chidock/shared/mobile';
import type { EdgePadding } from 'react-native-maps';
import { LegKind, SelectionWarning, type Trip, type TripLeg } from '@/services/api/types';
import { formatDistance } from '@/utils/format';
import { DistanceUnit } from '@/types/distanceUnit';
import { CompassDirection } from '@/utils/geo/compassDirection';
import type { JourneyRequest } from '@/types/journeyTypes';
import { layout } from '@/theme/layout';
import { DEFAULT_SPAN_METERS } from '@/constants';
import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  PillSide,
  RouteState,
  RouteStyle,
  type SceneCamera,
  type SceneMarker,
  type SceneRoute,
} from '@/types/mapTypes';
import { destinationMarker, originMarker, polylinePoints } from '@/utils/map/tripMarkers';
import { ResultViewKind, type CommuteAway } from '@/utils/results/resultView';

// Room for the top bar. MapCanvas already keeps the map's bottom edge above the panel.
const FIT_PADDING: EdgePadding = {
  top: 140,
  right: 70,
  bottom: layout.fitGapAbovePanel,
  left: 70,
};
const STATION_PADDING: EdgePadding = {
  top: 140,
  right: layout.stationPinHalfWidth,
  bottom: layout.fitGapAbovePanel,
  left: layout.stationPinHalfWidth,
};
const NO_ROUTES: SceneRoute[] = [];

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

function hasPickupWarning(trip: Trip): boolean {
  return trip.warnings.some((warning) => pickupWarnings.has(warning));
}

function walkRoute(leg: TripLeg, index: number, state = RouteState.Active): SceneRoute {
  return { id: `walk-${index}`, style: RouteStyle.Walk, state, points: polylinePoints(leg) };
}

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

export function awayLabel({ distanceMeters, direction }: CommuteAway, unit: DistanceUnit): string {
  return `${arrows[direction]} You're ${formatDistance(distanceMeters, unit)} ${direction}`;
}

function isMostlyEast(from: LatLng, to: LatLng): boolean {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  return east > Math.abs(north);
}

function stationMarkers(trip: Trip): SceneMarker[] {
  const { pickup, dropoff } = trip;
  // The pills face each other as designed, unless they would meet between side-by-side pins.
  const faceAway = pickup && dropoff && isMostlyEast(pickup, dropoff);
  const markers: SceneMarker[] = [];
  if (pickup) {
    const { id, bikes: count, ebikes } = pickup;
    const at = point(pickup);
    markers.push(
      hasPickupWarning(trip)
        ? { kind: MarkerKind.NearbyStation, id, at, count, ebikes, tone: MarkerTone.Low }
        : {
            kind: MarkerKind.Pickup,
            id,
            at,
            pill: { count, ebikes, side: faceAway ? PillSide.Left : PillSide.Right },
          },
    );
  }
  if (dropoff) {
    markers.push({
      kind: MarkerKind.Dropoff,
      id: dropoff.id,
      at: point(dropoff),
      pill: { count: dropoff.docks, side: faceAway ? PillSide.Right : PillSide.Left },
    });
  }
  return markers;
}

export function markersFor(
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

export function routesFor(trip: Trip | null, kind: ResultViewKind | null): SceneRoute[] {
  const first = trip?.legs[0];
  const walkFirst =
    first?.kind === LegKind.Walk &&
    (kind === ResultViewKind.Warning || kind === ResultViewKind.WalkInstead);
  return walkFirst ? [walkRoute(first, 0)] : NO_ROUTES;
}

export function cameraFor(
  request: JourneyRequest,
  trip: Trip | null,
  kind: ResultViewKind | null,
): SceneCamera {
  const fit = (points: LatLng[], padding = FIT_PADDING): SceneCamera => ({
    kind: CameraKind.Fit,
    points: points.map(point),
    padding,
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
      return fit([request.origin, ...stations, request.destination], STATION_PADDING);
    }
    case null:
      return fit([request.origin, request.destination]);
  }
}
