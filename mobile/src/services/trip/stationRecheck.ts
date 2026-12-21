import { StationMode, type LatLng } from '@chidock/shared/mobile';
import type { ApiClient } from '@/services/api/client';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { LegKind, type Station } from '@/services/api/types';
import {
  TripEventType,
  type ActiveTrip,
  type Replacement,
  type TripEvent,
} from '@/types/trip/tripTypes';
import { legProgress } from '@/utils/trip/progress';

export interface RecheckDeps {
  api: Pick<ApiClient, 'station' | 'nearbyStations' | 'directions'>;
  /** The rider's latest fresh position; null when location is unavailable. */
  position: LatLng | null;
  now: () => number;
}

// The nearest other station is enough; the current one may still be in the list.
const NEARBY_LIMIT = 2;

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

function minimum(trip: ActiveTrip, mode: StationMode): number {
  return mode === StationMode.Pickup ? trip.minBikes : trip.minDocks;
}

async function findReplacement(
  trip: ActiveTrip,
  mode: StationMode,
  { api, position }: RecheckDeps,
): Promise<Replacement | null> {
  const current = mode === StationMode.Pickup ? trip.pickup : trip.dropoff;
  // A new pickup is the nearest to the rider; a new dropoff is the nearest to the destination.
  const searchAt =
    mode === StationMode.Pickup
      ? (position ?? point(trip.legs[0].from))
      : point(trip.request.destination);
  const { stations, snapshot } = await api.nearbyStations({
    at: searchAt,
    mode,
    min: minimum(trip, mode),
    limit: NEARBY_LIMIT,
  });
  if (snapshot.stale) {
    throw new Error('Replacement availability is outdated');
  }
  const station = stations.find(({ id }) => id !== current.id);
  if (!station) {
    return null;
  }
  const at = point(station);

  if (mode === StationMode.Pickup) {
    const from = position ?? point(trip.legs[0].from);
    const [walk, ride] = await Promise.all([
      api.directions({ from, to: at, mode: LegKind.Walk }),
      api.directions({ from: at, to: point(trip.dropoff), mode: LegKind.Ride }),
    ]);
    // Compare with the walk the rider still has ahead, not the walk they planned.
    const remaining = legProgress(trip.legs[0], position).remainingSeconds;
    return { station, legs: [walk, ride], extraWalkSeconds: walk.durationSeconds - remaining };
  }

  const from = position ?? point(trip.legs[1].from);
  const [ride, walk] = await Promise.all([
    api.directions({ from, to: at, mode: LegKind.Ride }),
    api.directions({ from: at, to: point(trip.request.destination), mode: LegKind.Walk }),
  ]);
  return {
    station,
    legs: [ride, walk],
    extraWalkSeconds: walk.durationSeconds - trip.legs[2].durationSeconds,
  };
}

/** Checks the station on the current leg and, when it fell below the minimum, looks for another. */
export async function recheckStation(
  trip: ActiveTrip,
  mode: StationMode,
  manual: boolean,
  deps: RecheckDeps,
): Promise<TripEvent> {
  const stationId = mode === StationMode.Pickup ? trip.pickup.id : trip.dropoff.id;

  let station: Station | null;
  try {
    const answer = await deps.api.station(stationId, { mode, min: minimum(trip, mode) });
    if (answer.snapshot.stale || answer.station.meetsThreshold) {
      return {
        type: TripEventType.StationChecked,
        mode,
        stationId,
        station: answer.station,
        stale: answer.snapshot.stale,
        at: deps.now(),
      };
    }
    station = answer.station;
  } catch (error) {
    if (!(error instanceof ApiFailure && error.kind === ApiFailureKind.NotFound)) {
      return { type: TripEventType.CheckFailed, mode, stationId, at: deps.now() };
    }
    station = null;
  }

  let replacement: Replacement | null = null;
  let lookupFailed = false;
  try {
    replacement = await findReplacement(trip, mode, deps);
  } catch {
    lookupFailed = true;
  }
  return {
    type: TripEventType.StationBelowMinimum,
    mode,
    stationId,
    station,
    replacement,
    lookupFailed,
    manual,
    at: deps.now(),
  };
}
