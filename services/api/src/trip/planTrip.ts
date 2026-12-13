import {
  StationMode,
  chooseSelection,
  type LatLng,
  type Selection,
  type SelectionWarning,
} from '@chidock/shared';

import { ApiError, ErrorCode } from '../errors.js';
import { translateMapsErrors } from '../maps/errors.js';
import { TransportType, type MapsProvider } from '../maps/types.js';
import { toStationDto } from '../presenters.js';
import type { StationReader } from '../stations/repository.js';
import {
  LegKind,
  TripOutcome,
  TripPlanKind,
  type TripLeg,
  type TripPlan,
  type TripResult,
} from './types.js';

export {
  LegKind,
  TripOutcome,
  TripPlanKind,
  type TripLeg,
  type TripPlan,
  type TripResult,
  type TripTotals,
} from './types.js';

interface TripEndpoints {
  from: LatLng;
  to: LatLng;
  minBikes: number;
  minDocks: number;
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

export async function selectTrip(
  { from, to, minBikes, minDocks, now }: TripEndpoints,
  reader: StationReader,
): Promise<TripPlan> {
  // An unreachable destination is the more common and more useful message.
  if (!(await reader.inServiceArea(to))) {
    return { kind: TripPlanKind.Outside, outcome: TripOutcome.DestinationOutsideServiceArea };
  }
  if (!(await reader.inServiceArea(from))) {
    return { kind: TripPlanKind.Outside, outcome: TripOutcome.OriginOutsideServiceArea };
  }

  const pickup = chooseSelection(
    StationMode.Pickup,
    await reader.selectionCandidates({ point: from, mode: StationMode.Pickup, min: minBikes, now }),
  );
  const dropoff = chooseSelection(
    StationMode.Dropoff,
    await reader.selectionCandidates({ point: to, mode: StationMode.Dropoff, min: minDocks, now }),
  );
  if (!pickup || !dropoff) {
    throw new ApiError(503, ErrorCode.NoUsableStation, 'No usable station near this trip');
  }

  if (pickup.station.id === dropoff.station.id) return { kind: TripPlanKind.Walk, from, to };

  const present = (selection: Selection, mode: StationMode, min: number) =>
    toStationDto(selection.station, { distanceMeters: selection.distanceMeters, mode, min, now });
  return {
    kind: TripPlanKind.Ride,
    from,
    to,
    pickup: present(pickup, StationMode.Pickup, minBikes),
    dropoff: present(dropoff, StationMode.Dropoff, minDocks),
    warnings: [pickup.warning, dropoff.warning].filter(
      (warning): warning is SelectionWarning => warning !== null,
    ),
  };
}

export async function routeTrip(plan: TripPlan, maps: MapsProvider): Promise<TripResult> {
  switch (plan.kind) {
    case TripPlanKind.Outside:
      return noTrip(plan.outcome);
    case TripPlanKind.Walk: {
      const legs = await fetchLegs([fetchLeg(maps, LegKind.Walk, plan.from, plan.to)]);
      return withTotals(TripOutcome.WalkInstead, legs, {
        pickup: null,
        dropoff: null,
        warnings: [],
      });
    }
    case TripPlanKind.Ride: {
      const { from, to, pickup, dropoff, warnings } = plan;
      const pickupPoint = latLng(pickup);
      const dropoffPoint = latLng(dropoff);
      const legs = await fetchLegs([
        fetchLeg(maps, LegKind.Walk, from, pickupPoint),
        fetchLeg(maps, LegKind.Ride, pickupPoint, dropoffPoint),
        fetchLeg(maps, LegKind.Walk, dropoffPoint, to),
      ]);
      return withTotals(TripOutcome.Ok, legs, { pickup, dropoff, warnings });
    }
  }
}
