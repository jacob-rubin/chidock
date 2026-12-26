import type { LatLng } from '@chidock/shared';

import type { MapsProviderKind } from '../config.js';

/** Values match Apple Maps' transportType parameter. */
export enum TransportType {
  Walking = 'Walking',
  Cycling = 'Cycling',
}

export enum MapsOperation {
  Search = 'search',
  Lookup = 'lookup',
  Directions = 'directions',
}

export enum MapsRequestOutcome {
  Ok = 'ok',
  Error = 'error',
}

export interface Place {
  /** Apple's Place ID, the only place detail its terms let the app save. */
  id: string | null;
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
  /** IDs without a place are left out, so match answers by ID. */
  lookup(ids: readonly string[]): Promise<Place[]>;
  directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions>;
}

/** Messages name the operation and status only; Apple URLs carry coordinates and queries. */
export class MapsUpstreamError extends Error {
  override name = 'MapsUpstreamError';
}
