import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { vi } from 'vitest';

import { DatabaseAuth } from '@chidock/shared/db';

import type { RefreshConfig } from '../src/config.js';
import type { FetchImpl } from '../src/feeds.js';

export const INFO_URL = 'https://feeds.test/station_information.json';
export const STATUS_URL = 'https://feeds.test/station_status.json';

/** Feed URLs for fakeFetch and a database that refuses connections, so a write fails fast. */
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

export interface FakeFetch {
  fetchImpl: FetchImpl;
  calls: { url: string; init: RequestInit | undefined }[];
}

export function fakeFetch(replies: { info?: FeedReply; status?: FeedReply } = {}): FakeFetch {
  const byUrl = new Map<string, FeedReply>([
    [INFO_URL, replies.info ?? { json: sampleStationInformationFeed }],
    [STATUS_URL, replies.status ?? { json: sampleStationStatusFeed }],
  ]);
  const calls: FakeFetch['calls'] = [];
  const fetchImpl: FetchImpl = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    const reply = byUrl.get(url);
    if (!reply) throw new TypeError('fetch failed');
    if ('reject' in reply) throw reply.reject;
    if ('response' in reply) return reply.response();
    return Response.json(reply.json);
  };
  return { fetchImpl, calls };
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
