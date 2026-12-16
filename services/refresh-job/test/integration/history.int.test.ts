import { createTestDatabase, type TestDatabase } from '@chidock/shared/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { refresh } from '../../src/refresh.js';
import {
  INFO_URL,
  STATUS_URL,
  captureStdout,
  stubEnv,
  stubFetch,
  type FakeBigQuery,
} from '../helpers.js';

const bigquery = vi.hoisted((): FakeBigQuery => ({ inserts: [] }));

vi.mock('@google-cloud/bigquery', async () =>
  (await import('../helpers.js')).fakeBigQueryModule(bigquery),
);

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
    expect(
      bigquery.inserts.map(({ dataset, table, rows }) => [dataset, table, rows.length]),
    ).toEqual([['chidock', 'history', 6]]);

    await refreshWithHistory();
    expect(bigquery.inserts).toHaveLength(1);
  });
});
