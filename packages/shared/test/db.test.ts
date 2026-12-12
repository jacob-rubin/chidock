import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';

import {
  DatabaseAuth,
  TransactionError,
  TransactionMode,
  createPool,
  loadDatabaseSettings,
  withTransaction,
} from '../src/db.js';

it('keeps a background error on an idle database connection from crashing the workload', async () => {
  const database = await createPool(
    { auth: DatabaseAuth.Password, connectionString: 'postgres://localhost/chidock' },
    { max: 1 },
  );
  try {
    expect(() => database.pool.emit('error', new Error('connection lost'))).not.toThrow();
  } finally {
    await database.close();
  }
});

describe('loadDatabaseSettings', () => {
  it('loads a local password connection', () => {
    expect(loadDatabaseSettings({ DATABASE_URL: 'postgres://localhost/chidock' })).toEqual({
      auth: DatabaseAuth.Password,
      connectionString: 'postgres://localhost/chidock',
    });
  });

  it('loads IAM settings and defaults the database name', () => {
    expect(
      loadDatabaseSettings({ DATABASE_INSTANCE: 'project:region:db', DATABASE_USER: 'api@p.iam' }),
    ).toEqual({
      auth: DatabaseAuth.Iam,
      instance: 'project:region:db',
      user: 'api@p.iam',
      database: 'chidock',
    });
  });

  it.each([
    {},
    { DATABASE_INSTANCE: 'project:region:db' },
    { DATABASE_USER: 'api@p.iam' },
    { DATABASE_URL: 'postgres://localhost/db', DATABASE_INSTANCE: 'project:region:db' },
    { DATABASE_URL: 'postgres://localhost/db', K_SERVICE: 'api' },
    { DATABASE_URL: 'postgres://localhost/db', CLOUD_RUN_JOB: 'refresh' },
  ])('rejects invalid settings %#', (env) => {
    expect(() => loadDatabaseSettings(env)).toThrow();
  });
});

describe('withTransaction', () => {
  const failure = (message: string) => Object.assign(new Error(message), { code: '40001' });

  function fakePool(fail: Partial<Record<string, Error>> = {}) {
    const statements: string[] = [];
    const client = {
      query: vi.fn(async (text: string) => {
        statements.push(text);
        if (fail[text]) throw fail[text];
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as pg.Pool;
    return { pool, client, statements };
  }

  it('commits, returns the result, and returns the connection to the pool', async () => {
    const { pool, client, statements } = fakePool();
    await expect(
      withTransaction(pool, TransactionMode.ReadWrite, async () => 'done'),
    ).resolves.toBe('done');
    expect(statements).toEqual(['BEGIN', 'COMMIT']);
    expect(client.release).toHaveBeenCalledExactlyOnceWith();
  });

  it('opens a read-only snapshot transaction', async () => {
    const { pool, statements } = fakePool();
    await withTransaction(pool, TransactionMode.ReadSnapshot, async () => undefined);
    expect(statements[0]).toBe('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ');
  });

  it('rolls back and rethrows the error from work', async () => {
    const { pool, client, statements } = fakePool();
    const error = new Error('work failed');
    await expect(
      withTransaction(pool, TransactionMode.ReadWrite, async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(statements).toEqual(['BEGIN', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledExactlyOnceWith();
  });

  it('closes a connection that cannot roll back and keeps the original error', async () => {
    const { pool, client } = fakePool({ ROLLBACK: new Error('connection terminated') });
    const error = new Error('work failed');
    await expect(
      withTransaction(pool, TransactionMode.ReadWrite, async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(client.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each(['BEGIN', 'COMMIT'])('wraps a failed %s and rolls back', async (statement) => {
    const cause = failure('database error');
    const { pool, client, statements } = fakePool({ [statement]: cause });
    const error = await withTransaction(pool, TransactionMode.ReadWrite, async () => 1).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(TransactionError);
    expect(error).toMatchObject({ message: `Database ${statement} failed`, cause });
    expect(statements.at(-1)).toBe('ROLLBACK');
    expect(client.release).toHaveBeenCalledExactlyOnceWith();
  });

  it('wraps a connection failure', async () => {
    const cause = new Error('connect ECONNREFUSED');
    const pool = { connect: () => Promise.reject(cause) } as unknown as pg.Pool;
    const work = vi.fn();
    const error = await withTransaction(pool, TransactionMode.ReadWrite, work).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(TransactionError);
    expect(error).toMatchObject({ message: 'Database connect failed', cause });
    expect(work).not.toHaveBeenCalled();
  });
});
