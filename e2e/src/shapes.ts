import { FailureCode, ensure } from './failure.js';
import { NEARBY_MIN_BIKES } from './requests.js';

// Handwritten on purpose: importing the API or shared schemas would hide contract drift.

/** Matches the API's stale threshold and the smoke check's snapshot age limit. */
export const MAX_SNAPSHOT_AGE_SECONDS = 600;
export enum TripOutcome {
  Ok = 'ok',
  WalkInstead = 'walk_instead',
}

export enum LegKind {
  Walk = 'walk',
  Ride = 'ride',
}

export interface StationDto {
  id: string;
  name: string;
  lat: number;
  lng: number;
  capacity: number;
  bikes: number;
  ebikes: number;
  docks: number;
  renting: boolean;
  returning: boolean;
  lastReportedAt: string;
  distanceMeters?: number;
  meetsThreshold?: boolean;
}

export interface SnapshotMeta {
  fetchedAt: string;
  ageSeconds: number;
  stale: boolean;
}

export interface NearbyResponse {
  stations: [StationDto, ...StationDto[]];
  snapshot: SnapshotMeta;
}

export interface StationResponse {
  station: StationDto;
  snapshot: SnapshotMeta;
}

export interface Leg {
  kind: LegKind;
}

export interface TripResponse {
  outcome: TripOutcome;
  pickup: StationDto | null;
  dropoff: StationDto | null;
  legs: Leg[];
  snapshot: SnapshotMeta;
}

export interface Place {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
}

export interface HealthResponse {
  ok: true;
  version: string;
}

type Json = Record<string, unknown>;

const LEG_KINDS = new Set<unknown>(Object.values(LegKind));
const PASSING_OUTCOMES = new Set<unknown>(Object.values(TripOutcome));

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown): Json {
  ensure(isRecord(value), FailureCode.InvalidBody);
  return value;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNonEmptyString = (value: unknown): value is string => isString(value) && value !== '';
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;
const isLat = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 90;
const isLng = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 180;
const isIsoTime = (value: unknown): value is string =>
  isString(value) && !Number.isNaN(Date.parse(value));

function shape(condition: unknown): asserts condition {
  ensure(condition, FailureCode.InvalidBody);
}

function validateStation(value: unknown): StationDto {
  const s = record(value);
  shape(
    isNonEmptyString(s.id) &&
      isString(s.name) &&
      isLat(s.lat) &&
      isLng(s.lng) &&
      isCount(s.capacity) &&
      isCount(s.bikes) &&
      isCount(s.ebikes) &&
      isCount(s.docks) &&
      isBoolean(s.renting) &&
      isBoolean(s.returning) &&
      isIsoTime(s.lastReportedAt) &&
      (s.distanceMeters === undefined || isCount(s.distanceMeters)) &&
      (s.meetsThreshold === undefined || isBoolean(s.meetsThreshold)),
  );
  return s as unknown as StationDto;
}

function validateSnapshotMeta(value: unknown): SnapshotMeta {
  const meta = record(value);
  shape(isIsoTime(meta.fetchedAt) && isCount(meta.ageSeconds) && isBoolean(meta.stale));
  return meta as unknown as SnapshotMeta;
}

function ensureFresh(meta: SnapshotMeta): void {
  ensure(!meta.stale && meta.ageSeconds <= MAX_SNAPSHOT_AGE_SECONDS, FailureCode.SnapshotStale);
}

export function errorCode(body: unknown): unknown {
  return isRecord(body) && isRecord(body.error) ? body.error.code : undefined;
}

export function validateHealth(body: unknown): HealthResponse {
  const health = record(body);
  shape(health.ok === true && isNonEmptyString(health.version));
  return health as unknown as HealthResponse;
}

/** A pickup search with min=1: nearest first, every station usable, snapshot fresh. */
export function validateNearby(body: unknown): NearbyResponse {
  const response = record(body);
  shape(Array.isArray(response.stations) && response.stations.length > 0);
  const stations = response.stations.map(validateStation);
  let previous = 0;
  for (const station of stations) {
    shape(station.distanceMeters !== undefined && station.distanceMeters >= previous);
    shape(station.bikes >= NEARBY_MIN_BIKES && station.meetsThreshold === true);
    previous = station.distanceMeters;
  }
  const snapshot = validateSnapshotMeta(response.snapshot);
  ensureFresh(snapshot);
  return { stations: stations as NearbyResponse['stations'], snapshot };
}

export function validateStationResponse(body: unknown): StationResponse {
  const response = record(body);
  return {
    station: validateStation(response.station),
    snapshot: validateSnapshotMeta(response.snapshot),
  };
}

function validateLeg(value: unknown): Leg {
  const leg = record(value);
  shape(LEG_KINDS.has(leg.kind) && isCount(leg.distanceMeters) && isCount(leg.durationSeconds));
  return leg as unknown as Leg;
}

function sameKinds(legs: Leg[], kinds: LegKind[]): boolean {
  return legs.length === kinds.length && legs.every((leg, i) => leg.kind === kinds[i]);
}

/** Live availability decides between ok and walk_instead; both are healthy outcomes. */
export function validateTrip(body: unknown): TripResponse {
  const trip = record(body);
  shape(isString(trip.outcome));
  ensure(PASSING_OUTCOMES.has(trip.outcome), FailureCode.UnexpectedOutcome);
  shape(Array.isArray(trip.legs));
  const legs = trip.legs.map(validateLeg);
  const snapshot = validateSnapshotMeta(trip.snapshot);

  if (trip.outcome === TripOutcome.Ok) {
    const pickup = validateStation(trip.pickup);
    const dropoff = validateStation(trip.dropoff);
    shape(pickup.id !== dropoff.id);
    shape(sameKinds(legs, [LegKind.Walk, LegKind.Ride, LegKind.Walk]));
    ensureFresh(snapshot);
    return { outcome: TripOutcome.Ok, pickup, dropoff, legs, snapshot };
  }
  shape(trip.pickup === null && trip.dropoff === null);
  shape(sameKinds(legs, [LegKind.Walk]));
  return { outcome: TripOutcome.WalkInstead, pickup: null, dropoff: null, legs, snapshot };
}

export function validatePlaces(body: unknown): Place[] {
  const response = record(body);
  shape(Array.isArray(response.places) && response.places.length > 0);
  return response.places.map((value) => {
    const place = record(value);
    shape(
      isNonEmptyString(place.name) &&
        (place.address === null || isString(place.address)) &&
        isLat(place.lat) &&
        isLng(place.lng),
    );
    return place as unknown as Place;
  });
}
