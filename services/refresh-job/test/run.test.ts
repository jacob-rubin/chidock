import {
  FIXTURE_NOW,
  sampleStationInformationFeed,
  sampleStationStatusFeed,
} from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { RefreshError, RefreshReason } from '../src/errors.js';
import { runRefresh } from '../src/run.js';
import {
  TEST_CONFIG,
  captureRejection,
  fakeFetch,
  recordingWriter,
  type FeedReply,
} from './helpers.js';

const SAMPLE_STATS = {
  infoCount: 7,
  statusCount: 7,
  matched: 6,
  unmatchedInfo: 1,
  unmatchedStatus: 1,
  invalidInfo: 0,
  invalidStatus: 1,
};

/** Sample feeds with only the given station_status station IDs kept. */
function statusKeeping(count: number): FeedReply {
  const feed = structuredClone(sampleStationStatusFeed);
  const infoIds = new Set(sampleStationInformationFeed.data.stations.map((s) => s.station_id));
  feed.data.stations = feed.data.stations.filter((s) => infoIds.has(s.station_id)).slice(0, count);
  return { json: feed };
}

/** Station feeds of `count` matched stations whose names are `nameLength` characters long. */
function syntheticFeeds(
  count: number,
  nameLength: number,
): { info: { json: unknown }; status: { json: unknown } } {
  const info = structuredClone(sampleStationInformationFeed);
  const status = structuredClone(sampleStationStatusFeed);
  const infoTemplate = info.data.stations[0]!;
  const statusTemplate = status.data.stations[0]!;
  info.data.stations = [];
  status.data.stations = [];
  for (let i = 0; i < count; i += 1) {
    const id = String(1_000_000 + i);
    info.data.stations.push({ ...infoTemplate, station_id: id, name: 'N'.repeat(nameLength) });
    status.data.stations.push({ ...statusTemplate, station_id: id });
  }
  return { info: { json: info }, status: { json: status } };
}

async function expectFailure(
  replies: { info?: FeedReply; status?: FeedReply },
  reason: RefreshReason,
): Promise<RefreshError> {
  const writer = recordingWriter();
  const error = await captureRejection(
    runRefresh({
      config: TEST_CONFIG,
      writer,
      fetchImpl: fakeFetch(replies).fetchImpl,
      now: () => FIXTURE_NOW,
    }),
  );
  expect(error).toBeInstanceOf(RefreshError);
  expect((error as RefreshError).reason).toBe(reason);
  expect(writer.written).toHaveLength(0);
  return error as RefreshError;
}

describe('runRefresh', () => {
  it('writes the merged snapshot and reports what it wrote', async () => {
    const writer = recordingWriter();
    const result = await runRefresh({
      config: TEST_CONFIG,
      writer,
      fetchImpl: fakeFetch().fetchImpl,
      now: () => FIXTURE_NOW,
    });

    expect(writer.written).toHaveLength(1);
    const snapshot = writer.written[0]!;
    expect(snapshot.stations).toHaveLength(6);
    expect(snapshot.fetchedAt).toEqual(FIXTURE_NOW);

    expect(result.stationCount).toBe(6);
    expect(result.fetchedAt).toEqual(FIXTURE_NOW);
    expect(result.stats).toEqual(SAMPLE_STATS);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(writer.closed).toBe(0);
  });

  it('stamps fetchedAt after both feeds have downloaded', async () => {
    const fake = fakeFetch();
    const callsSeenByClock: number[] = [];
    await runRefresh({
      config: TEST_CONFIG,
      writer: recordingWriter(),
      fetchImpl: fake.fetchImpl,
      now: () => {
        callsSeenByClock.push(fake.calls.length);
        return FIXTURE_NOW;
      },
    });
    expect(callsSeenByClock).toEqual([2]);
  });

  it.each([
    [RefreshReason.HttpStatus, { status: { response: () => new Response('', { status: 503 }) } }],
    [RefreshReason.Network, { info: { reject: new TypeError('fetch failed') } }],
    [RefreshReason.InvalidJson, { info: { response: () => new Response('nope') } }],
    [RefreshReason.InvalidShape, { status: { json: { data: {} } } }],
  ] as const)('fails with %s from fetching and writes nothing', async (reason, replies) => {
    await expectFailure(replies, reason);
  });

  it('fails with EMPTY_SNAPSHOT when both feeds have no stations', async () => {
    const info = structuredClone(sampleStationInformationFeed);
    const status = structuredClone(sampleStationStatusFeed);
    info.data.stations = [];
    status.data.stations = [];
    await expectFailure(
      { info: { json: info }, status: { json: status } },
      RefreshReason.EmptySnapshot,
    );
  });

  it('fails with EMPTY_SNAPSHOT when no station matches', async () => {
    await expectFailure({ status: statusKeeping(0) }, RefreshReason.EmptySnapshot);
  });

  it('fails with TOO_FEW_MATCHED when fewer than half the stations match', async () => {
    const error = await expectFailure({ status: statusKeeping(3) }, RefreshReason.TooFewMatched);
    expect(error.message).toBe('only 3 of 7 stations have a status');
  });

  it('rejects a mostly malformed information feed and writes nothing', async () => {
    const feeds = syntheticFeeds(1, 20);
    const info = feeds.info.json as { data: { stations: unknown[] } };
    for (let i = 0; i < 99; i += 1) info.data.stations.push({ station_id: `bad-${i}` });
    const error = await expectFailure(
      { info: feeds.info, status: feeds.status },
      RefreshReason.TooFewMatched,
    );
    expect(error.message).toBe('only 1 of 100 stations have a status');
  });

  it('still accepts a healthy feed with one malformed information row', async () => {
    const feeds = syntheticFeeds(4, 20);
    const info = feeds.info.json as { data: { stations: unknown[] } };
    info.data.stations.push({ station_id: 'bad-row' });
    const writer = recordingWriter();
    const result = await runRefresh({
      config: TEST_CONFIG,
      writer,
      fetchImpl: fakeFetch({ info: feeds.info, status: feeds.status }).fetchImpl,
      now: () => FIXTURE_NOW,
    });
    expect(result.stationCount).toBe(4);
    expect(writer.written).toHaveLength(1);
  });

  it('accepts exactly half or more matched', async () => {
    const writer = recordingWriter();
    const result = await runRefresh({
      config: TEST_CONFIG,
      writer,
      fetchImpl: fakeFetch({ status: statusKeeping(4) }).fetchImpl,
      now: () => FIXTURE_NOW,
    });
    expect(result.stationCount).toBe(4);
    expect(writer.written).toHaveLength(1);
  });

  it('accepts a realistic 2,100-station snapshot', async () => {
    const result = await runRefresh({
      config: TEST_CONFIG,
      writer: recordingWriter(),
      fetchImpl: fakeFetch(syntheticFeeds(2_100, 40)).fetchImpl,
      now: () => FIXTURE_NOW,
    });
    expect(result.stationCount).toBe(2_100);
  });

  it('wraps a writer failure as WRITE_FAILED', async () => {
    const cause = new Error('7 PERMISSION_DENIED: Missing or insufficient permissions.');
    const error = await captureRejection(
      runRefresh({
        config: TEST_CONFIG,
        writer: recordingWriter({ failWith: cause }),
        fetchImpl: fakeFetch().fetchImpl,
        now: () => FIXTURE_NOW,
      }),
    );
    expect(error).toBeInstanceOf(RefreshError);
    expect((error as RefreshError).reason).toBe('WRITE_FAILED');
    expect((error as RefreshError).cause).toBe(cause);
    expect((error as RefreshError).message).toBe('snapshot write failed');
  });
});
