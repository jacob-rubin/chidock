import { StationMode } from '@chidock/shared';
import type { DatabasePool } from '@chidock/shared/db';
import { FIXTURE_NOW, LOOP } from '@chidock/shared/testing';
import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { createDeferredStationRepository } from '../../src/stations/deferredRepository.js';
import { StationRepositoryError } from '../../src/stations/repository.js';
import { buildTestApp } from '../helpers.js';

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
