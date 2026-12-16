import { createTestDatabase, type TestDatabase } from '@chidock/shared/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { refresh } from '../../src/refresh.js';
import { INFO_URL, STATUS_URL, captureStdout, stubEnv, stubFetch } from '../helpers.js';

const inserts = vi.hoisted((): object[][] => []);

vi.mock('../../src/history.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/history.js')>();
  return {
    ...original,
    openHistoryTable: (ref: string | undefined) =>
      ref === 'chidock.history'
        ? {
            insert: async (rows: object[]) => {
              inserts.push(rows);
            },
          }
        : undefined,
  };
});

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database?.drop();
});

async function refreshWithHistory() {
  stubEnv({
    DATABASE_URL: database.refreshUrl,
    GBFS_STATION_INFORMATION_URL: INFO_URL,
    GBFS_STATION_STATUS_URL: STATUS_URL,
    HISTORY_TABLE: 'chidock.history',
  });
  stubFetch();
  const stdout = captureStdout();
  try {
    await refresh();
  } finally {
    stdout.restore();
  }
}

describe('refresh history', () => {
  it('inserts every station on the first run and nothing when no station changed', async () => {
    await refreshWithHistory();
    expect(inserts.map((rows) => rows.length)).toEqual([6]);

    await refreshWithHistory();
    expect(inserts.map((rows) => rows.length)).toEqual([6]);
  });
});
