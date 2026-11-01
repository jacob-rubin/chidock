import type { LatLng, SelectionWarning } from '@chidock/shared';

import type { RouteStep } from '../maps/types.js';
import type { StationDto } from '../schemas.js';

export enum TripOutcome {
  Ok = 'ok',
  WalkInstead = 'walk_instead',
  DestinationOutsideServiceArea = 'destination_outside_service_area',
  OriginOutsideServiceArea = 'origin_outside_service_area',
}

export enum LegKind {
  Walk = 'walk',
  Ride = 'ride',
}

export interface TripLeg {
  kind: LegKind;
  from: LatLng;
  to: LatLng;
  distanceMeters: number;
  durationSeconds: number;
  polyline: Array<[number, number]>;
  steps: RouteStep[];
}

export interface TripTotals {
  distanceMeters: number;
  durationSeconds: number;
}

export interface TripResult {
  outcome: TripOutcome;
  pickup: StationDto | null;
  dropoff: StationDto | null;
  legs: TripLeg[];
  totals: TripTotals;
  warnings: SelectionWarning[];
}
