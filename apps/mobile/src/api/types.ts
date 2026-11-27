import type { components } from './schema';

type Schemas = components['schemas'];

export type Trip = Schemas['Trip'];
export type TripLeg = Schemas['TripLeg'];
export type Station = Schemas['Station'];
export type SnapshotMeta = Schemas['SnapshotMeta'];
export type Place = Schemas['Place'];
export type LatLngDto = Schemas['LatLng'];

export enum TripOutcome {
  Ok = 'ok',
  WalkInstead = 'walk_instead',
  DestinationOutsideServiceArea = 'destination_outside_service_area',
  OriginOutsideServiceArea = 'origin_outside_service_area',
}

export enum TripWarning {
  LowAvailabilityPickup = 'LOW_AVAILABILITY_PICKUP',
  LowAvailabilityDropoff = 'LOW_AVAILABILITY_DROPOFF',
  FarPickup = 'FAR_PICKUP',
  FarDropoff = 'FAR_DROPOFF',
}

export enum StationMode {
  Pickup = 'pickup',
  Dropoff = 'dropoff',
}

export enum LegKind {
  Walk = 'walk',
  Ride = 'ride',
}

export enum ApiErrorCode {
  ValidationError = 'VALIDATION_ERROR',
  AppCheckRequired = 'APP_CHECK_REQUIRED',
  AppCheckInvalid = 'APP_CHECK_INVALID',
  StationNotFound = 'STATION_NOT_FOUND',
  NotFound = 'NOT_FOUND',
  RateLimited = 'RATE_LIMITED',
  MapsUpstreamError = 'MAPS_UPSTREAM_ERROR',
  SnapshotUnavailable = 'SNAPSHOT_UNAVAILABLE',
  NoUsableStation = 'NO_USABLE_STATION',
  InternalError = 'INTERNAL_ERROR',
}
