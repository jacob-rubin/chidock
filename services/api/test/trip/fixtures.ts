import type { CompactStation, LatLng } from '@chidock/shared';
import { LOOP, makeSnapshot, makeStation, offsetMeters } from '@chidock/shared/testing';
import { vi, type MockInstance } from 'vitest';

import { FakeMapsProvider } from '../../src/maps/fake.js';
import type { MapsProvider } from '../../src/maps/types.js';
import { captureLogger } from '../helpers.js';

export const ORIGIN = LOOP;
/** 3 km north of the origin. */
export const DESTINATION = offsetMeters(LOOP, 3000, 0);

export function station(
  id: string,
  near: LatLng,
  northMeters: number,
  overrides: Partial<CompactStation> = {},
): CompactStation {
  return makeStation({
    id,
    name: `Station ${id}`,
    ...offsetMeters(near, northMeters, 0),
    bikes: 6,
    docks: 6,
    ...overrides,
  });
}

/** Pickup "P" 100 m north of the origin and dropoff "D" 100 m south of the destination. */
export function tripStations(
  pickup: Partial<CompactStation> = {},
  dropoff: Partial<CompactStation> = {},
): CompactStation[] {
  return [station('P', ORIGIN, 100, pickup), station('D', DESTINATION, -100, dropoff)];
}

export const snapshotOf = (stations: CompactStation[]) => makeSnapshot(stations);

/** The fake provider with spies on its methods. */
export function spyMaps(): {
  maps: MapsProvider;
  search: MockInstance<MapsProvider['search']>;
  lookup: MockInstance<MapsProvider['lookup']>;
  directions: MockInstance<MapsProvider['directions']>;
} {
  const maps = new FakeMapsProvider(captureLogger().log);
  return {
    maps,
    search: vi.spyOn(maps, 'search'),
    lookup: vi.spyOn(maps, 'lookup'),
    directions: vi.spyOn(maps, 'directions'),
  };
}
