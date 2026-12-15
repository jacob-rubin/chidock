import { createTestDatabase, type TestDatabase } from '@chidock/shared/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refresh } from '../../src/refresh.js';
import { INFO_URL, STATUS_URL, captureStdout, stubEnv, stubFetch } from '../helpers.js';

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database?.drop();
});

async function refreshAndCapture() {
  stubEnv({
    DATABASE_URL: database.refreshUrl,
    GBFS_STATION_INFORMATION_URL: INFO_URL,
    GBFS_STATION_STATUS_URL: STATUS_URL,
  });
  stubFetch();
  const stdout = captureStdout();
  try {
    const ok = await refresh();
    return { ok, lines: stdout.lines };
  } finally {
    stdout.restore();
  }
}

describe('refresh against PostGIS', () => {
  it('logs one snapshot_written line with the changed-station count', async () => {
    const first = await refreshAndCapture();
    expect(first.ok).toBe(true);
    expect(first.lines).toEqual([
      {
        severity: 'INFO',
        message: 'snapshot written',
        event: 'snapshot_written',
        stationCount: 6,
        changedCount: 6,
        durationMs: expect.any(Number),
      },
    ]);

    const second = await refreshAndCapture();
    expect(second.ok).toBe(true);
    expect(second.lines).toEqual([expect.objectContaining({ stationCount: 6, changedCount: 0 })]);

    const admin = new pg.Pool({ connectionString: database.adminUrl });
    try {
      const { rows } = await admin.query('SELECT count(*)::int AS count FROM snapshots');
      expect(rows[0].count).toBe(6);
    } finally {
      await admin.end();
    }
  });
});
