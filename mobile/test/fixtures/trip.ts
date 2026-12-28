import type { Station, Trip, TripLeg } from '@/services/api/types';
import { TripOutcome } from '@/services/api/types';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';

export const LOOP = { lat: 41.8781, lng: -87.6298 };
export const OUTSIDE_CHICAGO = { lat: LOOP.lat + 5, lng: LOOP.lng };
export const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };
export const PICKUP_AT = { lat: 41.8807, lng: -87.6411 };
export const DROPOFF_AT = { lat: 41.8899, lng: -87.6343 };

export const SNAPSHOT = { fetchedAt: '2026-11-26T14:31:20Z', ageSeconds: 40, stale: false };

/** 40 seconds before the given time. */
export function reportedBefore(now: Date, seconds = 40): string {
  return new Date(now.getTime() - seconds * 1000).toISOString();
}

export function pickupStation(overrides: Partial<Station> = {}): Station {
  return {
    id: 'pickup-1',
    name: 'Clinton St & Monroe St',
    ...PICKUP_AT,
    capacity: 23,
    bikes: 8,
    ebikes: 3,
    docks: 15,
    renting: true,
    returning: true,
    lastReportedAt: '2026-11-26T14:31:20Z',
    ...overrides,
  };
}

export function dropoffStation(overrides: Partial<Station> = {}): Station {
  return {
    id: 'dropoff-1',
    name: 'Wells St & Hubbard St',
    ...DROPOFF_AT,
    capacity: 19,
    bikes: 13,
    ebikes: 1,
    docks: 6,
    renting: true,
    returning: true,
    lastReportedAt: '2026-11-26T14:31:00Z',
    ...overrides,
  };
}

export function leg(
  kind: TripLeg['kind'],
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  distanceMeters: number,
  durationSeconds: number,
): TripLeg {
  return {
    kind,
    from,
    to,
    distanceMeters,
    durationSeconds,
    polyline: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    steps: [],
  };
}

/** The design's trip: 3 min walk, 9 min ride, 2 min walk, 14 min and 2.8 km in all. */
export function okTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    outcome: TripOutcome.Ok,
    pickup: pickupStation(),
    dropoff: dropoffStation(),
    legs: [
      leg('walk', LOOP, PICKUP_AT, 210, 180),
      leg('ride', PICKUP_AT, DROPOFF_AT, 2400, 540),
      leg('walk', DROPOFF_AT, NAVY_PIER, 180, 120),
    ],
    totals: { distanceMeters: 2790, durationSeconds: 840 },
    warnings: [],
    snapshot: SNAPSHOT,
    ...overrides,
  };
}

export function walkInsteadTrip(): Trip {
  return {
    outcome: TripOutcome.WalkInstead,
    pickup: null,
    dropoff: null,
    legs: [leg('walk', LOOP, NAVY_PIER, 320, 240)],
    totals: { distanceMeters: 320, durationSeconds: 240 },
    warnings: [],
    snapshot: SNAPSHOT,
  };
}

export function outsideTrip(
  outcome: TripOutcome.DestinationOutsideServiceArea | TripOutcome.OriginOutsideServiceArea,
): Trip {
  return {
    outcome,
    pickup: null,
    dropoff: null,
    legs: [],
    totals: { distanceMeters: 0, durationSeconds: 0 },
    warnings: [],
    snapshot: SNAPSHOT,
  };
}

export const WORK = { label: 'Work', detail: 'Navy Pier', ...NAVY_PIER };

export function fromMyLocation(at = LOOP): JourneyRequest {
  return {
    origin: { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, ...at },
    destination: WORK,
    commuteId: null,
  };
}

export function homeToWorkCommute(): JourneyRequest {
  return {
    origin: { kind: OriginKind.Commute, label: 'Home', detail: 'West Loop', ...LOOP },
    destination: WORK,
    commuteId: 'c1',
  };
}
