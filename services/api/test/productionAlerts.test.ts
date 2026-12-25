import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { LOOP, makeSnapshot, offsetMeters } from '@chidock/shared/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AUTH,
  InMemoryStationRepository,
  buildTestApp,
  failingStationRepository,
  testSnapshot,
  type TestApp,
  type TestAppOptions,
} from './helpers.js';

const terraform = readFileSync(
  new URL('../../../terraform/prod/monitoring.tf', import.meta.url),
  'utf8',
);

const NEARBY = `/v1/stations/nearby?lat=${LOOP.lat}&lng=${LOOP.lng}&mode=pickup`;

type LogEntry = Record<string, unknown>;

/** The log filter Terraform gives Google for one log-based metric. */
function metricFilter(name: string): string {
  const block = terraform.split(`resource "google_logging_metric" "${name}" {`)[1];
  const quoted = block?.match(/^\s*filter\s*=\s*(".*")$/m)?.[1];
  if (!quoted) throw new Error(`No filter for ${name}`);
  return JSON.parse(quoted) as string;
}

function fieldValue(entry: LogEntry, path: string): unknown {
  const cloudEntry = {
    resource: { type: 'cloud_run_revision', labels: { service_name: 'chidock-api' } },
    jsonPayload: entry,
  };
  return path
    .split('.')
    .reduce<unknown>((value, key) => (value as LogEntry | undefined)?.[key], cloudEntry);
}

/** Evaluates the parts of Google's filter language that these filters use. */
function matches(filter: string, entry: LogEntry): boolean {
  return filter.split(' AND ').every((term) => {
    const [, path, operator, literal] = term.match(/^([\w.]+)(=~|>=|=)(.+)$/) ?? [];
    if (!path || !operator || !literal) throw new Error(`Unsupported filter term: ${term}`);
    const actual = fieldValue(entry, path);
    const expected = JSON.parse(literal) as string | number;
    if (operator === '=~') {
      return typeof actual === 'string' && new RegExp(String(expected)).test(actual);
    }
    if (operator === '>=') return typeof actual === 'number' && actual >= Number(expected);
    return actual === expected;
  });
}

let t: TestApp | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await t?.app.close();
  t = undefined;
});

async function get(url: string, options: TestAppOptions = {}) {
  t = await buildTestApp(options);
  const response = await t.app.inject({ method: 'GET', url, headers: AUTH });
  return { response, entries: t.logs.entries() };
}

describe('api_snapshot_read_failed metric', () => {
  const filter = metricFilter('api_snapshot_read_failed');

  it('counts a failed station read once', async () => {
    const { response, entries } = await get(NEARBY, {
      stationRepository: failingStationRepository(),
    });
    expect(response.statusCode).toBe(503);
    expect(entries.filter((entry) => matches(filter, entry))).toHaveLength(1);
  });

  it('ignores a trip with no usable station, which is also a 503', async () => {
    const closed = testSnapshot().stations.map((station) => ({ ...station, renting: false }));
    const to = offsetMeters(LOOP, 900, 0);
    const { response, entries } = await get(
      `/v1/trip?from=${LOOP.lat},${LOOP.lng}&to=${to.lat},${to.lng}`,
      { snapshot: makeSnapshot(closed) },
    );
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('NO_USABLE_STATION');
    expect(entries.filter((entry) => matches(filter, entry))).toEqual([]);
  });
});

describe('api_slow_request metric', () => {
  const filter = metricFilter('api_slow_request');

  async function requestTaking(milliseconds: number): Promise<LogEntry[]> {
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const stationRepository = new InMemoryStationRepository(testSnapshot());
    const nearby = stationRepository.nearby.bind(stationRepository);
    stationRepository.nearby = (query) => {
      clock += milliseconds;
      return nearby(query);
    };
    const { response, entries } = await get(NEARBY, { stationRepository });
    expect(response.statusCode).toBe(200);
    return entries;
  }

  it('counts a /v1 request that takes five seconds once', async () => {
    const entries = await requestTaking(5000);
    expect(entries.filter((entry) => matches(filter, entry))).toHaveLength(1);
  });

  it('ignores a faster request', async () => {
    const entries = await requestTaking(4999);
    expect(entries).toContainEqual(expect.objectContaining({ event: 'request', latencyMs: 4999 }));
    expect(entries.filter((entry) => matches(filter, entry))).toEqual([]);
  });

  it('ignores slow requests outside /v1', async () => {
    const [slow] = (await requestTaking(5000)).filter((entry) => matches(filter, entry));
    expect(matches(filter, { ...slow, route: '/health' })).toBe(false);
  });
});
