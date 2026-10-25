import { defaultSnapshotFilePath } from '@chidock/shared';
import { describe, expect, it } from 'vitest';

import { SnapshotWriterKind, loadConfig } from '../src/config.js';
import { RefreshError } from '../src/errors.js';

const INFO_URL = 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json';
const STATUS_URL = 'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json';

function expectInvalidConfig(env: NodeJS.ProcessEnv, mentions: string): void {
  let error: unknown;
  try {
    loadConfig(env);
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(RefreshError);
  expect((error as RefreshError).reason).toBe('INVALID_CONFIG');
  expect((error as RefreshError).message).toContain(mentions);
}

describe('loadConfig', () => {
  it('accepts the SNAPSHOT_WRITER values', () => {
    expect(SnapshotWriterKind).toEqual({ Firestore: 'firestore', File: 'file' });
  });

  it('defaults to the firestore writer, Divvy 2.3 URLs, and a 15 s timeout', () => {
    expect(loadConfig({ GCP_PROJECT_ID: 'chidock-dev-ab12' })).toEqual({
      snapshotWriter: 'firestore',
      gcpProjectId: 'chidock-dev-ab12',
      snapshotFile: defaultSnapshotFilePath(),
      stationInformationUrl: INFO_URL,
      stationStatusUrl: STATUS_URL,
      fetchTimeoutMs: 15000,
    });
  });

  it('requires GCP_PROJECT_ID for the firestore writer', () => {
    expectInvalidConfig({}, 'GCP_PROJECT_ID');
    expectInvalidConfig({ SNAPSHOT_WRITER: 'firestore', GCP_PROJECT_ID: '' }, 'GCP_PROJECT_ID');
  });

  it('does not require GCP_PROJECT_ID for the file writer', () => {
    const config = loadConfig({ SNAPSHOT_WRITER: 'file' });
    expect(config.snapshotWriter).toBe('file');
    expect(config.gcpProjectId).toBeUndefined();
    expect(config.snapshotFile).toBe(defaultSnapshotFilePath());
  });

  it('reads every override', () => {
    expect(
      loadConfig({
        SNAPSHOT_WRITER: 'file',
        SNAPSHOT_FILE: '/tmp/x/snapshot.json',
        GBFS_STATION_INFORMATION_URL: 'http://127.0.0.1:9/info.json',
        GBFS_STATION_STATUS_URL: 'http://127.0.0.1:9/status.json',
        FETCH_TIMEOUT_MS: '2500',
      }),
    ).toEqual({
      snapshotWriter: 'file',
      gcpProjectId: undefined,
      snapshotFile: '/tmp/x/snapshot.json',
      stationInformationUrl: 'http://127.0.0.1:9/info.json',
      stationStatusUrl: 'http://127.0.0.1:9/status.json',
      fetchTimeoutMs: 2500,
    });
  });

  it('rejects an unknown writer', () => {
    expectInvalidConfig({ SNAPSHOT_WRITER: 'memory' }, 'SNAPSHOT_WRITER');
  });

  it.each(['0', '-1', '1.5', 'abc', ''])('rejects FETCH_TIMEOUT_MS=%j', (value) => {
    expectInvalidConfig({ SNAPSHOT_WRITER: 'file', FETCH_TIMEOUT_MS: value }, 'FETCH_TIMEOUT_MS');
  });

  it.each(['not a url', 'ftp://example.com/feed.json'])('rejects feed URL %j', (value) => {
    expectInvalidConfig(
      { SNAPSHOT_WRITER: 'file', GBFS_STATION_STATUS_URL: value },
      'GBFS_STATION_STATUS_URL',
    );
  });
});
