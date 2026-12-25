import { haversineMeters, type LatLng } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import { MapsProviderKind } from '../config.js';
import { chicagoSuggestions } from './placeSearch.js';
import { FIXTURE_PLACES } from './places.fixture.js';
import {
  MapsOperation,
  TransportType,
  type Directions,
  type MapsProvider,
  type Place,
} from './types.js';
import { logMapsRequest } from './usageLog.js';

/** Street routes are longer than the straight line. */
const DETOUR_FACTOR = 1.3;
const SPEED_METERS_PER_SECOND: Record<TransportType, number> = {
  [TransportType.Walking]: 1.4,
  [TransportType.Cycling]: 4.5,
};
const INSTRUCTION: Record<TransportType, string> = {
  [TransportType.Walking]: 'Walk to destination',
  [TransportType.Cycling]: 'Ride to destination',
};

/** Deterministic routing and search for tests and environments without Apple Maps credentials. */
export class FakeMapsProvider implements MapsProvider {
  readonly name = MapsProviderKind.Fake;

  constructor(
    private readonly log: FastifyBaseLogger,
    private readonly places: readonly Place[] = FIXTURE_PLACES,
  ) {}

  search(q: string, near: LatLng): Promise<Place[]> {
    return logMapsRequest(this.log, this.name, MapsOperation.Search, async () => {
      const needle = q.trim().toLowerCase();
      return chicagoSuggestions(
        this.places
          .filter((place) => place.name.toLowerCase().includes(needle))
          .map((place) => ({ place, distance: haversineMeters(near, place) }))
          .sort((a, b) => a.distance - b.distance)
          .map(({ place }) => ({ ...place })),
      );
    });
  }

  lookup(ids: readonly string[]): Promise<Place[]> {
    return logMapsRequest(this.log, this.name, MapsOperation.Lookup, async () =>
      ids.flatMap((id) => this.places.find((place) => place.id === id) ?? []),
    );
  }

  directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions> {
    return logMapsRequest(this.log, this.name, MapsOperation.Directions, async () => {
      const distanceMeters = Math.round(haversineMeters(from, to) * DETOUR_FACTOR);
      return {
        distanceMeters,
        durationSeconds: Math.round(distanceMeters / SPEED_METERS_PER_SECOND[transport]),
        polyline: [
          [from.lat, from.lng],
          [to.lat, to.lng],
        ],
        steps: [{ instruction: INSTRUCTION[transport], distanceMeters, pathIndex: 0 }],
      };
    });
  }
}
