import type { LatLng } from '@chidock/shared';

import type { MapsProviderKind } from '../config.js';

/** Values match Apple Maps' transportType parameter. */
export enum TransportType {
  Walking = 'Walking',
  Cycling = 'Cycling',
}

export enum MapsOperation {
  Search = 'search',
  Directions = 'directions',
}

export enum MapsRequestOutcome {
  Ok = 'ok',
  Error = 'error',
}

export interface Place {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
}

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  /** Index in the leg polyline where this step starts. */
  pathIndex: number;
}

export interface Directions {
  distanceMeters: number;
  durationSeconds: number;
  /** [lat, lng] pairs. */
  polyline: Array<[number, number]>;
  steps: RouteStep[];
}

export interface MapsProvider {
  readonly name: MapsProviderKind;
  search(q: string, near: LatLng): Promise<Place[]>;
  directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions>;
}

/** Product cap on place search results, for every provider. */
export const MAX_PLACES = 8;

/** Messages name the operation and status only; Apple URLs carry coordinates and queries. */
export class MapsUpstreamError extends Error {
  override name = 'MapsUpstreamError';
}
