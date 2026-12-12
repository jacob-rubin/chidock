import { DatabaseAuth } from '@chidock/shared/db';
import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';
import { RefreshError } from '../src/errors.js';

const DATABASE_URL = 'postgres://chidock_refresh:dev@localhost:5432/chidock';

describe('loadConfig', () => {
  it('loads database settings, Divvy 2.3 URLs, and a 15 s timeout', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      database: { auth: DatabaseAuth.Password, connectionString: DATABASE_URL },
      stationInformationUrl: 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json',
      stationStatusUrl: 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json',
      fetchTimeoutMs: 15000,
    });
  });

  it('reads feed and timeout overrides', () => {
    expect(
      loadConfig({
        DATABASE_URL,
        GBFS_STATION_INFORMATION_URL: 'http://127.0.0.1:9/info.json',
        GBFS_STATION_STATUS_URL: 'http://127.0.0.1:9/status.json',
        FETCH_TIMEOUT_MS: '2500',
      }),
    ).toMatchObject({ fetchTimeoutMs: 2500 });
  });

  it.each([
    {},
    { DATABASE_URL, FETCH_TIMEOUT_MS: '0' },
    { DATABASE_URL, GBFS_STATION_STATUS_URL: 'ftp://example.com/feed.json' },
  ])('rejects invalid configuration %#', (env) => {
    expect(() => loadConfig(env)).toThrow(RefreshError);
  });
});
