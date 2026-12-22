import { StationMode } from '@chidock/shared';
import { FIXTURE_NOW, LOOP } from '@chidock/shared/testing';
import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import {
  PostgresStationRepository,
  StationRepositoryError,
  type NearbyQuery,
} from '../../src/stations/repository.js';

const nearbyQuery: NearbyQuery = {
  point: LOOP,
  mode: StationMode.Pickup,
  min: 0,
  limit: 20,
  now: FIXTURE_NOW,
};

const sqlError = (code: string) => Object.assign(new Error('database error'), { code });

function fakePool(query: (text: string) => Promise<unknown>) {
  const client = { query: vi.fn(query), release: vi.fn() };
  const pool = {
    connect: vi.fn(async () => client),
    query: vi.fn(query),
  } as unknown as pg.Pool;
  return { pool, client };
}

const sampleRow = (fetchedAt: Date) => ({
  fetched_at: fetchedAt,
  station_id: '1001',
  name: 'State St & Adams St',
  lat: LOOP.lat,
  lng: LOOP.lng,
  capacity: 15,
  bikes: 6,
  ebikes: 2,
  docks: 9,
  is_renting: true,
  is_returning: true,
  last_reported: FIXTURE_NOW,
  meters: 42.5,
});

describe('PostgresStationRepository', () => {
  it('reports a connection failure as a repository error', async () => {
    const pool = {
      connect: () => Promise.reject(sqlError('ECONNREFUSED')),
    } as unknown as pg.Pool;
    await expect(new PostgresStationRepository(pool).read(async () => 1)).rejects.toBeInstanceOf(
      StationRepositoryError,
    );
  });

  it('reports a failed BEGIN as a repository error with its SQL state', async () => {
    const { pool } = fakePool(async (text) => {
      if (text.startsWith('BEGIN')) throw sqlError('57P03');
      return { rows: [] };
    });
    const error = await new PostgresStationRepository(pool).read(async () => 1).catch((e) => e);
    expect(error).toBeInstanceOf(StationRepositoryError);
    expect(error.sqlState).toBe('57P03');
  });

  it('passes errors from the caller through unchanged', async () => {
    const { pool } = fakePool(async () => ({ rows: [{ current: new Date() }] }));
    const notFound = new ApiError(404, ErrorCode.StationNotFound, 'Station not found');
    await expect(
      new PostgresStationRepository(pool).read(async () => {
        throw notFound;
      }),
    ).rejects.toBe(notFound);
  });

  it('nearby executes a single pool.query without BEGIN/COMMIT', async () => {
    const fetchedAt = new Date('2026-12-21T12:00:00Z');
    const { pool } = fakePool(async () => ({ rows: [sampleRow(fetchedAt)] }));
    const result = await new PostgresStationRepository(pool).nearby(nearbyQuery);
    expect(pool.connect).not.toHaveBeenCalled();
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(result.fetchedAt).toEqual(fetchedAt);
    expect(result.stations).toHaveLength(1);
    expect(result.stations[0]).toMatchObject({
      distanceMeters: 42.5,
      station: { id: '1001', bikes: 6 },
    });
  });

  it('nearby returns empty stations when a snapshot exists but nothing matches', async () => {
    const fetchedAt = new Date('2026-12-21T12:00:00Z');
    const { pool } = fakePool(async () => ({
      rows: [{ fetched_at: fetchedAt, station_id: null }],
    }));
    const result = await new PostgresStationRepository(pool).nearby({ ...nearbyQuery, min: 50 });
    expect(result).toEqual({ stations: [], fetchedAt });
  });

  it('nearby throws StationRepositoryError when no snapshot exists or query fails', async () => {
    const empty = fakePool(async () => ({ rows: [{ fetched_at: null, station_id: null }] }));
    await expect(new PostgresStationRepository(empty.pool).nearby(nearbyQuery)).rejects.toThrow(
      'No current station snapshot',
    );

    const failing = fakePool(async () => {
      throw sqlError('57P03');
    });
    const error = await new PostgresStationRepository(failing.pool)
      .nearby(nearbyQuery)
      .catch((e) => e);
    expect(error).toBeInstanceOf(StationRepositoryError);
    expect(error.sqlState).toBe('57P03');
  });

  it('byId executes a single pool.query and handles found, missing, and empty snapshot', async () => {
    const fetchedAt = new Date('2026-12-21T12:00:00Z');
    const found = fakePool(async () => ({ rows: [sampleRow(fetchedAt)] }));
    const hit = await new PostgresStationRepository(found.pool).byId('1001');
    expect(found.pool.connect).not.toHaveBeenCalled();
    expect(found.pool.query).toHaveBeenCalledTimes(1);
    expect(hit.fetchedAt).toEqual(fetchedAt);
    expect(hit.station?.id).toBe('1001');

    const missing = fakePool(async () => ({ rows: [{ fetched_at: fetchedAt, station_id: null }] }));
    expect(await new PostgresStationRepository(missing.pool).byId('9999')).toEqual({
      station: null,
      fetchedAt,
    });

    const empty = fakePool(async () => ({ rows: [{ fetched_at: null, station_id: null }] }));
    await expect(new PostgresStationRepository(empty.pool).byId('1001')).rejects.toThrow(
      'No current station snapshot',
    );
  });
});
