import type { Snapshot } from '@chidock/shared';
import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';

import { DatabaseAuth } from '@chidock/shared/db';

import type { JobConfig } from '../src/config.js';
import type { FetchImpl } from '../src/fetchFeeds.js';
import { WriteOutcome, type SnapshotWriter } from '../src/writers/types.js';

export const INFO_URL = 'https://feeds.test/station_information.json';
export const STATUS_URL = 'https://feeds.test/station_status.json';

export const TEST_CONFIG: JobConfig = {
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

export interface RecordingWriter extends SnapshotWriter {
  written: Snapshot[];
  closed: number;
}

export function recordingWriter(options: { failWith?: Error } = {}): RecordingWriter {
  const writer: RecordingWriter = {
    written: [],
    closed: 0,
    async write(snapshot) {
      if (options.failWith) throw options.failWith;
      writer.written.push(snapshot);
      return WriteOutcome.Written;
    },
    async close() {
      writer.closed += 1;
    },
  };
  return writer;
}

export async function captureRejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the promise to reject');
}
