import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { vi } from 'vitest';

import { DatabaseAuth } from '@chidock/shared/db';

import type { RefreshConfig } from '../src/config.js';

export const INFO_URL = 'https://feeds.test/station_information.json';
export const STATUS_URL = 'https://feeds.test/station_status.json';

/** Feed URLs for stubFetch and a database that refuses connections, so a write fails fast. */
export const TEST_ENV = {
  DATABASE_URL: 'postgres://chidock_refresh:dev@127.0.0.1:9/chidock',
  GBFS_STATION_INFORMATION_URL: INFO_URL,
  GBFS_STATION_STATUS_URL: STATUS_URL,
};

export const TEST_CONFIG: RefreshConfig = {
  database: { auth: DatabaseAuth.Password, connectionString: 'postgres://localhost/chidock' },
  stationInformationUrl: INFO_URL,
  stationStatusUrl: STATUS_URL,
  fetchTimeoutMs: 1000,
};

/** What a fake feed URL answers: a JSON value, a raw response, or an error to reject with. */
export type FeedReply = { json: unknown } | { response: () => Response } | { reject: unknown };

export type FetchCall = { url: string; init: RequestInit | undefined };

export interface BigQueryInsert {
  dataset: string;
  table: string;
  rows: object[];
}

export interface FakeBigQuery {
  inserts: BigQueryInsert[];
  failure?: Error;
}

export function fakeBigQueryModule(fake: FakeBigQuery) {
  return {
    BigQuery: class {
      dataset(dataset: string) {
        return {
          table: (table: string) => ({
            insert: async (rows: object[]) => {
              fake.inserts.push({ dataset, table, rows });
              if (fake.failure) throw fake.failure;
            },
          }),
        };
      }
    },
  };
}

/** Replaces the global fetch with fake feed replies and returns the calls it receives. */
export function stubFetch(replies: { info?: FeedReply; status?: FeedReply } = {}): FetchCall[] {
  const byUrl = new Map<string, FeedReply>([
    [INFO_URL, replies.info ?? { json: sampleStationInformationFeed }],
    [STATUS_URL, replies.status ?? { json: sampleStationStatusFeed }],
  ]);
  const calls: FetchCall[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    const reply = byUrl.get(url);
    if (!reply) throw new TypeError('fetch failed');
    if ('reject' in reply) throw reply.reject;
    if ('response' in reply) return reply.response();
    return Response.json(reply.json);
  };
  vi.stubGlobal('fetch', fakeFetch);
  return calls;
}

const REFRESH_ENV_KEYS = [
  'DATABASE_URL',
  'DATABASE_INSTANCE',
  'DATABASE_USER',
  'DATABASE_NAME',
  'K_SERVICE',
  'CLOUD_RUN_JOB',
  'GBFS_STATION_INFORMATION_URL',
  'GBFS_STATION_STATUS_URL',
  'FETCH_TIMEOUT_MS',
  'HISTORY_TABLE',
];

/** Sets exactly these refresh settings in process.env, clearing any the shell provides. */
export function stubEnv(env: Record<string, string | undefined>): void {
  for (const key of REFRESH_ENV_KEYS) vi.stubEnv(key, env[key]);
}

export async function captureRejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the promise to reject');
}

/** Captures process.stdout until restore() and parses each JSON line. */
export function captureStdout() {
  let raw = '';
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    raw += String(chunk);
    return true;
  });
  return {
    get lines(): Record<string, unknown>[] {
      return raw
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
    },
    restore: () => spy.mockRestore(),
  };
}
