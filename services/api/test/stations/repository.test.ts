import { StationMode } from '@chidock/shared';
import type { DatabasePool } from '@chidock/shared/db';
import { FIXTURE_NOW, LOOP } from '@chidock/shared/testing';
import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import {
  PostgresStationRepository,
  StationRepositoryError,
  createDeferredStationRepository,
} from '../../src/stations/repository.js';
import { buildTestApp } from '../helpers.js';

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
    const result = await new PostgresStationRepository(pool).nearby({
      point: LOOP,
      mode: StationMode.Pickup,
      min: 0,
      limit: 20,
      now: FIXTURE_NOW,
    });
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
    const result = await new PostgresStationRepository(pool).nearby({
      point: LOOP,
      mode: StationMode.Pickup,
      min: 50,
      limit: 20,
      now: FIXTURE_NOW,
    });
    expect(result).toEqual({ stations: [], fetchedAt });
  });

  it('nearby throws StationRepositoryError when no snapshot exists or query fails', async () => {
    const empty = fakePool(async () => ({ rows: [{ fetched_at: null, station_id: null }] }));
    await expect(
      new PostgresStationRepository(empty.pool).nearby({
        point: LOOP,
        mode: StationMode.Pickup,
        min: 0,
        limit: 20,
        now: FIXTURE_NOW,
      }),
    ).rejects.toThrow('No current station snapshot');

    const failing = fakePool(async () => {
      throw sqlError('57P03');
    });
    const error = await new PostgresStationRepository(failing.pool)
      .nearby({
        point: LOOP,
        mode: StationMode.Pickup,
        min: 0,
        limit: 20,
        now: FIXTURE_NOW,
      })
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

describe('createDeferredStationRepository', () => {
  function fakeDatabase(fetchedAt = new Date('2026-12-21T12:00:00Z')): DatabasePool {
    const pool = {
      query: vi.fn(async (sql: string) => {
        if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }] };
        return { rows: [{ fetched_at: fetchedAt, station_id: null }] };
      }),
      connect: vi.fn(),
    } as unknown as pg.Pool;
    return { pool, close: vi.fn(async () => undefined) };
  }

  it('starts loadPool immediately without blocking /healthz and warms the pool', async () => {
    let resolveDb!: (db: DatabasePool) => void;
    const loadPool = vi.fn(
      () =>
        new Promise<DatabasePool>((resolve) => {
          resolveDb = resolve;
        }),
    );
    const repo = createDeferredStationRepository(loadPool);
    expect(loadPool).toHaveBeenCalledTimes(1);

    const { app } = await buildTestApp({ stationRepository: repo });
    try {
      expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
      const db = fakeDatabase();
      resolveDb(db);
      const result = await repo.nearby({
        point: LOOP,
        mode: StationMode.Pickup,
        min: 0,
        limit: 5,
        now: FIXTURE_NOW,
      });
      expect(result.stations).toEqual([]);
      expect(db.pool.query).toHaveBeenCalledWith('SELECT 1');
      await repo.close();
      expect(db.close).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it('wraps an initial loadPool failure and retries on the next call', async () => {
    const db = fakeDatabase();
    const loadPool = vi
      .fn<() => Promise<DatabasePool>>()
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce(db);

    const repo = createDeferredStationRepository(loadPool);
    await expect(repo.byId('1001')).rejects.toBeInstanceOf(StationRepositoryError);
    expect((await repo.byId('1001')).station).toBeNull();
    expect(loadPool).toHaveBeenCalledTimes(2);
    await repo.close();
  });

  it('does not open another pool after close', async () => {
    const loadPool = vi
      .fn<() => Promise<DatabasePool>>()
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValue(fakeDatabase());
    const repo = createDeferredStationRepository(loadPool);
    await expect(repo.byId('1001')).rejects.toBeInstanceOf(StationRepositoryError);
    await repo.close();
    await expect(repo.byId('1001')).rejects.toBeInstanceOf(StationRepositoryError);
    expect(loadPool).toHaveBeenCalledTimes(1);
  });

  it('sends a waiting query before closing the pool it was waiting for', async () => {
    let resolveDb!: (db: DatabasePool) => void;
    const repo = createDeferredStationRepository(
      () =>
        new Promise<DatabasePool>((resolve) => {
          resolveDb = resolve;
        }),
    );
    const waiting = repo.byId('1001');
    const closing = repo.close();
    const db = fakeDatabase();
    resolveDb(db);
    await Promise.all([waiting, closing]);
    // The first query is the SELECT 1 warmup.
    const [, stationQuery] = vi.mocked(db.pool.query).mock.invocationCallOrder;
    expect(stationQuery).toBeLessThan(vi.mocked(db.close).mock.invocationCallOrder[0]!);
  });
});
