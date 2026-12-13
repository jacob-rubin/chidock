import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import {
  PostgresStationRepository,
  StationRepositoryError,
} from '../../src/stations/repository.js';

const sqlError = (code: string) => Object.assign(new Error('database error'), { code });

function fakePool(query: (text: string) => Promise<unknown>) {
  const client = { query: vi.fn(query), release: vi.fn() };
  const pool = { connect: vi.fn(async () => client) } as unknown as pg.Pool;
  return { pool, client };
}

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
});
