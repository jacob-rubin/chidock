import { DatabaseAuth } from '@chidock/shared/db';
import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import { stubEnv } from './helpers.js';

const DATABASE_URL = 'postgres://chidock_refresh:dev@localhost:5432/chidock';

describe('loadConfig', () => {
  it('loads database settings, Divvy 2.3 URLs, and a 15 s timeout', () => {
    stubEnv({ DATABASE_URL });
    expect(loadConfig()).toEqual({
      database: { auth: DatabaseAuth.Password, connectionString: DATABASE_URL },
      stationInformationUrl: 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json',
      stationStatusUrl: 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json',
      fetchTimeoutMs: 15000,
    });
  });

  it('reads feed and timeout overrides', () => {
    stubEnv({
      DATABASE_URL,
      GBFS_STATION_INFORMATION_URL: 'http://127.0.0.1:9/info.json',
      GBFS_STATION_STATUS_URL: 'http://127.0.0.1:9/status.json',
      FETCH_TIMEOUT_MS: '2500',
    });
    expect(loadConfig()).toMatchObject({ fetchTimeoutMs: 2500 });
  });

  it('leaves history off unless HISTORY_TABLE is set', () => {
    stubEnv({ DATABASE_URL });
    expect(loadConfig().historyTable).toBeUndefined();
    stubEnv({ DATABASE_URL, HISTORY_TABLE: 'chidock.history' });
    expect(loadConfig().historyTable).toBe('chidock.history');
  });

  it.each([
    {},
    { DATABASE_URL, FETCH_TIMEOUT_MS: '0' },
    { DATABASE_URL, GBFS_STATION_STATUS_URL: 'ftp://example.com/feed.json' },
  ])('rejects invalid configuration %#', (env) => {
    stubEnv(env);
    expect(() => loadConfig()).toThrow(/^invalid configuration: /);
  });
});
