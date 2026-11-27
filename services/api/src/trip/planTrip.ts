import {
  StationMode,
  checkServiceArea,
  selectStation,
  type LatLng,
  type Selection,
  type SelectionWarning,
  type Snapshot,
} from '@chidock/shared';

import { ApiError, ErrorCode } from '../errors.js';
import { translateMapsErrors } from '../maps/errors.js';
import { TransportType, type MapsProvider } from '../maps/types.js';
import { toStationDto } from '../presenters.js';
import { LegKind, TripOutcome, type TripLeg, type TripResult } from './types.js';

export { LegKind, TripOutcome, type TripLeg, type TripResult, type TripTotals } from './types.js';

export interface PlanTripInput {
  from: LatLng;
  to: LatLng;
  minBikes: number;
  minDocks: number;
  snapshot: Snapshot;
  maps: MapsProvider;
  now: Date;
}

const TRANSPORT: Record<LegKind, TransportType> = {
  [LegKind.Walk]: TransportType.Walking,
  [LegKind.Ride]: TransportType.Cycling,
};

const latLng = ({ lat, lng }: LatLng): LatLng => ({ lat, lng });

function noTrip(outcome: TripOutcome): TripResult {
  return {
    outcome,
    pickup: null,
    dropoff: null,
    legs: [],
    totals: { distanceMeters: 0, durationSeconds: 0 },
    warnings: [],
  };
}

export async function fetchLeg(
  maps: MapsProvider,
  kind: LegKind,
  from: LatLng,
  to: LatLng,
): Promise<TripLeg> {
  const route = await maps.directions(from, to, TRANSPORT[kind]);
  return {
    kind,
    from,
    to,
    distanceMeters: Math.round(route.distanceMeters),
    durationSeconds: Math.round(route.durationSeconds),
    polyline: route.polyline,
    steps: route.steps,
  };
}

const fetchLegs = (legs: Promise<TripLeg>[]): Promise<TripLeg[]> =>
  translateMapsErrors(Promise.all(legs));

interface TripStations {
  pickup: TripResult['pickup'];
  dropoff: TripResult['dropoff'];
  warnings: TripResult['warnings'];
}

function withTotals(outcome: TripOutcome, legs: TripLeg[], stations: TripStations): TripResult {
  const totals = legs.reduce(
    (sum, leg) => ({
      distanceMeters: sum.distanceMeters + leg.distanceMeters,
      durationSeconds: sum.durationSeconds + leg.durationSeconds,
    }),
    { distanceMeters: 0, durationSeconds: 0 },
  );
  return { outcome, ...stations, legs, totals };
}

export async function planTrip({
  from,
  to,
  minBikes,
  minDocks,
  snapshot,
  maps,
  now,
}: PlanTripInput): Promise<TripResult> {
  const { stations } = snapshot;
  // An unreachable destination is the more common and more useful message.
  if (!checkServiceArea(to, stations)) return noTrip(TripOutcome.DestinationOutsideServiceArea);
  if (!checkServiceArea(from, stations)) return noTrip(TripOutcome.OriginOutsideServiceArea);

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const pickup = selectStation(StationMode.Pickup, from, minBikes, stations, nowSeconds);
  const dropoff = selectStation(StationMode.Dropoff, to, minDocks, stations, nowSeconds);
  if (!pickup || !dropoff) {
    throw new ApiError(503, ErrorCode.NoUsableStation, 'No usable station near this trip');
  }

  if (pickup.station.id === dropoff.station.id) {
    const legs = await fetchLegs([fetchLeg(maps, LegKind.Walk, from, to)]);
    return withTotals(TripOutcome.WalkInstead, legs, { pickup: null, dropoff: null, warnings: [] });
  }

  const pickupPoint = latLng(pickup.station);
  const dropoffPoint = latLng(dropoff.station);
  const legs = await fetchLegs([
    fetchLeg(maps, LegKind.Walk, from, pickupPoint),
    fetchLeg(maps, LegKind.Ride, pickupPoint, dropoffPoint),
    fetchLeg(maps, LegKind.Walk, dropoffPoint, to),
  ]);
  const present = (selection: Selection, mode: StationMode, min: number) =>
    toStationDto(selection.station, { distanceMeters: selection.distanceMeters, mode, min, now });
  const warnings = [pickup.warning, dropoff.warning].filter(
    (warning): warning is SelectionWarning => warning !== null,
  );
  return withTotals(TripOutcome.Ok, legs, {
    pickup: present(pickup, StationMode.Pickup, minBikes),
    dropoff: present(dropoff, StationMode.Dropoff, minDocks),
    warnings,
  });
}
