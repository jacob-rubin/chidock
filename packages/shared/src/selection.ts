import { compareIds } from './compare.js';
import { haversineMeters, type LatLng } from './geo.js';
import type { CompactStation } from './snapshot.js';

/** A station's last report must be at most this many seconds old to be usable. */
export const FRESHNESS_SECONDS = 3600;
/** About a 5-minute walk; a station within this radius needs no distance warning. */
export const NEAR_RADIUS_METERS = 400;
/** A point with no station (of any status) within this radius is outside the Divvy service area. */
export const SERVICE_AREA_RADIUS_METERS = 1500;
/** Threshold N: minimum bikes (pickup) or open docks (dropoff). */
export const DEFAULT_THRESHOLD = 2;
export const MIN_THRESHOLD = 1;
export const MAX_THRESHOLD = 20;

export enum StationMode {
  Pickup = 'pickup',
  Dropoff = 'dropoff',
}

export enum SelectionWarning {
  LowAvailabilityPickup = 'LOW_AVAILABILITY_PICKUP',
  LowAvailabilityDropoff = 'LOW_AVAILABILITY_DROPOFF',
  FarPickup = 'FAR_PICKUP',
  FarDropoff = 'FAR_DROPOFF',
}

export interface NearbyStation {
  station: CompactStation;
  distanceMeters: number;
}

export interface Selection extends NearbyStation {
  warning: SelectionWarning | null;
}

/** `bikes` already includes e-bikes. */
export function availableCount(station: CompactStation, mode: StationMode): number {
  return mode === StationMode.Pickup ? station.bikes : station.docks;
}

export function isUsable(station: CompactStation, mode: StationMode, nowSeconds: number): boolean {
  const open = mode === StationMode.Pickup ? station.renting : station.returning;
  return open && station.lastReported >= nowSeconds - FRESHNESS_SECONDS;
}

const byDistanceThenId = (a: NearbyStation, b: NearbyStation): number =>
  a.distanceMeters - b.distanceMeters || compareIds(a.station.id, b.station.id);

function usableWithDistance(
  mode: StationMode,
  point: LatLng,
  stations: readonly CompactStation[],
  nowSeconds: number,
): NearbyStation[] {
  return stations
    .filter((station) => isUsable(station, mode, nowSeconds))
    .map((station) => ({ station, distanceMeters: haversineMeters(point, station) }));
}

function nearest(candidates: NearbyStation[]): NearbyStation | undefined {
  return candidates.reduce<NearbyStation | undefined>(
    (best, c) => (best === undefined || byDistanceThenId(c, best) < 0 ? c : best),
    undefined,
  );
}

export function selectStation(
  mode: StationMode,
  point: LatLng,
  min: number,
  stations: readonly CompactStation[],
  nowSeconds: number,
): Selection | null {
  const usable = usableWithDistance(mode, point, stations, nowSeconds);

  const candidate = nearest(usable.filter((c) => availableCount(c.station, mode) >= min));
  if (candidate && candidate.distanceMeters <= NEAR_RADIUS_METERS) {
    return { ...candidate, warning: null };
  }

  const lowAvailability = usable
    .filter((c) => c.distanceMeters <= NEAR_RADIUS_METERS && availableCount(c.station, mode) >= 1)
    .sort(
      (a, b) =>
        availableCount(b.station, mode) - availableCount(a.station, mode) || byDistanceThenId(a, b),
    )[0];
  if (lowAvailability) {
    const warning =
      mode === StationMode.Pickup
        ? SelectionWarning.LowAvailabilityPickup
        : SelectionWarning.LowAvailabilityDropoff;
    return { ...lowAvailability, warning };
  }

  if (candidate) {
    const warning =
      mode === StationMode.Pickup ? SelectionWarning.FarPickup : SelectionWarning.FarDropoff;
    return { ...candidate, warning };
  }
  return null;
}

export function nearbyStations(
  mode: StationMode,
  point: LatLng,
  min: number,
  stations: readonly CompactStation[],
  nowSeconds: number,
  limit: number,
): NearbyStation[] {
  if (limit <= 0) return [];
  return usableWithDistance(mode, point, stations, nowSeconds)
    .filter((c) => availableCount(c.station, mode) >= min)
    .sort(byDistanceThenId)
    .slice(0, limit);
}

export function checkServiceArea(point: LatLng, stations: readonly CompactStation[]): boolean {
  return stations.some((station) => haversineMeters(point, station) <= SERVICE_AREA_RADIUS_METERS);
}
