import { describe, expect, it } from 'vitest';

import { E2eFailure, FailureCode } from '../../src/failure.js';
import type { ApiClient, ApiResponse, GetOptions } from '../../src/http.js';
import { checkStationConsistency } from '../../src/stationPair.js';
import { caught, nearbyBody, ok, station, stationBody } from './helpers.js';

const T1 = '2026-11-07T18:00:00.000Z';
const T2 = '2026-11-07T18:05:00.000Z';
const T3 = '2026-11-07T18:10:00.000Z';

interface Call {
  path: string;
  timeoutMs: number | undefined;
}

/** Replays responses in order; each request advances the fake clock by stepMs. */
function scripted(responses: Array<ApiResponse | Error>, stepMs = 0) {
  const calls: Call[] = [];
  const clock = { t: 0 };
  const client: ApiClient = {
    async get(path: string, options?: GetOptions) {
      calls.push({ path, timeoutMs: options?.timeoutMs });
      clock.t += stepMs;
      const next = responses.shift();
      if (next === undefined) throw new Error('unexpected request');
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { calls, client, now: () => clock.t };
}

const nearbyAt = (fetchedAt: string, id = 's1') => ok(nearbyBody([station({ id })], { fetchedAt }));
const stationAt = (fetchedAt: string, id = 's1', counts: Record<string, unknown> = {}) =>
  ok(stationBody({ id, ...counts }, { fetchedAt }));

describe('checkStationConsistency', () => {
  it('passes when one snapshot serves both requests with matching counts', async () => {
    const { calls, client, now } = scripted([nearbyAt(T1), stationAt(T1)]);
    expect(await checkStationConsistency(client, { now })).toEqual({
      stationId: 's1',
      attempts: 1,
    });
    expect(calls.map((c) => c.path)).toEqual(['/v1/stations/nearby', '/v1/stations/s1']);
  });

  it('retries with a fresh pair when the snapshot changes between requests', async () => {
    const { calls, client, now } = scripted([
      nearbyAt(T1, 's1'),
      stationAt(T2, 's1', { bikes: 1, docks: 14 }),
      nearbyAt(T2, 's2'),
      stationAt(T2, 's2'),
    ]);
    expect(await checkStationConsistency(client, { now })).toEqual({
      stationId: 's2',
      attempts: 2,
    });
    expect(calls[3]?.path).toBe('/v1/stations/s2');
  });

  const stationMissing = () =>
    ok({ error: { code: 'STATION_NOT_FOUND', message: 'Station not found' } }, 404);

  it('retries when a station disappears and then a consistent pair succeeds', async () => {
    const { calls, client, now } = scripted([
      nearbyAt(T1, 'gone'),
      stationMissing(),
      nearbyAt(T2, 's2'),
      stationAt(T2, 's2'),
    ]);
    expect(await checkStationConsistency(client, { now })).toEqual({
      stationId: 's2',
      attempts: 2,
    });
    expect(calls.map((call) => call.path)).toEqual([
      '/v1/stations/nearby',
      '/v1/stations/gone',
      '/v1/stations/nearby',
      '/v1/stations/s2',
    ]);
  });

  it('fails immediately when a station 404 has a different error code', async () => {
    const { calls, client, now } = scripted([
      nearbyAt(T1),
      ok({ error: { code: 'INTERNAL_ERROR', message: 'nope' } }, 404),
    ]);
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(
      FailureCode.UnexpectedStatus,
    );
    expect(calls).toHaveLength(2);
  });

  it('fails with SNAPSHOT_CHANGED when the station stays missing', async () => {
    const { calls, client, now } = scripted([
      nearbyAt(T1, 'gone'),
      stationMissing(),
      nearbyAt(T1, 'gone'),
      stationMissing(),
      nearbyAt(T1, 'gone'),
      stationMissing(),
    ]);
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(
      FailureCode.SnapshotChanged,
    );
    expect(calls).toHaveLength(6);
  });

  it('fails immediately on a count mismatch within one snapshot', async () => {
    const { calls, client, now } = scripted([nearbyAt(T1), stationAt(T1, 's1', { ebikes: 0 })]);
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(
      FailureCode.CountMismatch,
    );
    expect(calls).toHaveLength(2);
  });

  it.each([
    ['a nearby HTTP error', [ok({}, 503)], FailureCode.UnexpectedStatus, 1],
    ['a station HTTP error', [nearbyAt(T1), ok({}, 500)], FailureCode.UnexpectedStatus, 2],
    ['an invalid nearby body', [ok({ stations: [] })], FailureCode.InvalidBody, 1],
    ['an invalid station body', [nearbyAt(T1), ok({ station: {} })], FailureCode.InvalidBody, 2],
    [
      'a transport failure',
      [new E2eFailure(FailureCode.RequestFailed)],
      FailureCode.RequestFailed,
      1,
    ],
  ] as const)('fails without retry on %s', async (_name, responses, expected, requests) => {
    const { calls, client, now } = scripted([...responses]);
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(expected);
    expect(calls).toHaveLength(requests);
  });

  it('stops after three changed pairs with SNAPSHOT_CHANGED', async () => {
    const { calls, client, now } = scripted([
      nearbyAt(T1),
      stationAt(T2),
      nearbyAt(T2),
      stationAt(T3),
      nearbyAt(T1),
      stationAt(T3),
      nearbyAt(T3),
      stationAt(T3),
    ]);
    const error = await caught(checkStationConsistency(client, { now }));
    expect(error).toBeInstanceOf(E2eFailure);
    expect(error.message).toBe(FailureCode.SnapshotChanged);
    expect(calls).toHaveLength(6);
  });

  it('stops at the 25-second deadline with SNAPSHOT_CHANGED', async () => {
    const { calls, client, now } = scripted(
      [nearbyAt(T1), stationAt(T2), nearbyAt(T2), stationAt(T2)],
      13_000,
    );
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(
      FailureCode.SnapshotChanged,
    );
    expect(calls).toHaveLength(2);
  });

  it('caps each request timeout at the remaining budget', async () => {
    const { calls, client, now } = scripted(
      [nearbyAt(T1), stationAt(T2), nearbyAt(T2), stationAt(T3)],
      9_000,
    );
    expect((await caught(checkStationConsistency(client, { now }))).message).toBe(
      FailureCode.SnapshotChanged,
    );
    expect(calls.map((c) => c.timeoutMs)).toEqual([10_000, 10_000, 7_000]);
  });
});
