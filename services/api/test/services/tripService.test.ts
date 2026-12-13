import type { Snapshot } from '@chidock/shared';
import { FIXTURE_NOW, makeSnapshot } from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import { createTripService } from '../../src/services/tripService.js';
import { TripOutcome } from '../../src/trip/types.js';
import { InMemoryStationRepository, captureLogger } from '../helpers.js';
import { DESTINATION, ORIGIN, spyMaps, tripStations } from '../trip/fixtures.js';

const { log } = captureLogger();
const query = { from: ORIGIN, to: DESTINATION, minBikes: 2, minDocks: 2 };

function service(snapshot: Snapshot | null) {
  return createTripService({
    stationRepository: new InMemoryStationRepository(snapshot),
    maps: spyMaps().maps,
    now: () => FIXTURE_NOW,
  });
}

describe('createTripService', () => {
  it('plans the trip from the latest snapshot and adds snapshot metadata', async () => {
    const fetchedAt = new Date(FIXTURE_NOW.getTime() - 700_000);
    const result = await service(makeSnapshot(tripStations(), fetchedAt)).planTrip(query, log);
    expect(result.outcome).toBe(TripOutcome.Ok);
    expect([result.pickup?.id, result.dropoff?.id]).toEqual(['P', 'D']);
    expect(result.snapshot).toEqual({
      fetchedAt: fetchedAt.toISOString(),
      ageSeconds: 700,
      stale: true,
    });
  });

  it('adds snapshot metadata to outcomes without stations', async () => {
    const far = { ...query, to: { lat: 42.5, lng: -87.6 } };
    const result = await service(makeSnapshot(tripStations(), FIXTURE_NOW)).planTrip(far, log);
    expect(result.outcome).toBe(TripOutcome.DestinationOutsideServiceArea);
    expect(result.snapshot.ageSeconds).toBe(0);
  });

  it('rejects with 503 SNAPSHOT_UNAVAILABLE when there is no snapshot', async () => {
    const error = await service(null)
      .planTrip(query, log)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 503, code: ErrorCode.SnapshotUnavailable });
  });
});
