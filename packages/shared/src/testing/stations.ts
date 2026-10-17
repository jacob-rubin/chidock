import { EARTH_RADIUS_METERS, type LatLng } from '../geo.js';
import type { CompactStation, Snapshot } from '../snapshot.js';
import { FIXTURE_NOW, FIXTURE_NOW_SECONDS } from './time.js';

/** Chicago's Loop (State and Madison area). */
export const LOOP: LatLng = { lat: 41.8781, lng: -87.6298 };

const METERS_PER_DEGREE = (EARTH_RADIUS_METERS * Math.PI) / 180;

/**
 * Moves a point by a distance north and east (negative for south and west), using an
 * equirectangular approximation. Pure north/south offsets are exact under haversineMeters;
 * east/west offsets are accurate to well under a meter at test distances.
 */
export function offsetMeters(point: LatLng, northMeters: number, eastMeters: number): LatLng {
  const metersPerDegreeLng = METERS_PER_DEGREE * Math.cos((point.lat * Math.PI) / 180);
  return {
    lat: point.lat + northMeters / METERS_PER_DEGREE,
    lng: point.lng + eastMeters / metersPerDegreeLng,
  };
}

/** A fresh, open station at the Loop, with overrides applied. */
export function makeStation(overrides: Partial<CompactStation> = {}): CompactStation {
  return {
    id: '1945195957167804800',
    name: 'Test Station',
    lat: LOOP.lat,
    lng: LOOP.lng,
    capacity: 15,
    bikes: 5,
    ebikes: 1,
    docks: 8,
    renting: true,
    returning: true,
    lastReported: FIXTURE_NOW_SECONDS,
    ...overrides,
  };
}

/** Wraps stations in a valid snapshot. `feedLastUpdated` is the fetch time in Unix seconds. */
export function makeSnapshot(stations: CompactStation[], fetchedAt: Date = FIXTURE_NOW): Snapshot {
  return {
    schemaVersion: 1,
    fetchedAt,
    feedLastUpdated: Math.floor(fetchedAt.getTime() / 1000),
    stationCount: stations.length,
    stations,
  };
}
