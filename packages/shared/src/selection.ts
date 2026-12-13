import type { CompactStation } from './snapshot.js';

/** A station's last report must be at most this many seconds old to be usable. */
export const FRESHNESS_SECONDS = 3600;
/** About a 5-minute walk; a station within this radius needs no distance warning. */
export const NEAR_RADIUS_METERS = 400;
/** A point with no station within this radius is outside the Divvy service area. */
export const SERVICE_AREA_RADIUS_METERS = 1500;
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

export interface SelectionCandidates {
  nearest: NearbyStation | null;
  /** The usable station within 400 m with the most bikes or docks, if any has at least one. */
  lowAvailability: NearbyStation | null;
}

/** `bikes` already includes e-bikes. */
export function availableCount(station: CompactStation, mode: StationMode): number {
  return mode === StationMode.Pickup ? station.bikes : station.docks;
}

export function isUsable(station: CompactStation, mode: StationMode, nowSeconds: number): boolean {
  const open = mode === StationMode.Pickup ? station.renting : station.returning;
  return open && station.lastReported >= nowSeconds - FRESHNESS_SECONDS;
}

export function chooseSelection(
  mode: StationMode,
  candidates: SelectionCandidates,
): Selection | null {
  const { nearest, lowAvailability } = candidates;
  if (nearest && nearest.distanceMeters <= NEAR_RADIUS_METERS) {
    return { ...nearest, warning: null };
  }
  if (lowAvailability) {
    const warning =
      mode === StationMode.Pickup
        ? SelectionWarning.LowAvailabilityPickup
        : SelectionWarning.LowAvailabilityDropoff;
    return { ...lowAvailability, warning };
  }
  if (nearest) {
    const warning =
      mode === StationMode.Pickup ? SelectionWarning.FarPickup : SelectionWarning.FarDropoff;
    return { ...nearest, warning };
  }
  return null;
}
