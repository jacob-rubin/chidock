import { afterEach, describe, expect, it } from 'vitest';
import { makeSnapshot, makeStation } from '@chidock/shared/testing';

import { MapsProviderKind, loadConfig } from '../src/config.js';
import { Severity, loggerOptions } from '../src/logging.js';
import { StationRepositoryError } from '../src/stations/repository.js';
import { AUTH, VALID_TOKEN, buildTestApp, type TestApp } from './helpers.js';

let t: TestApp;
let built: TestApp | undefined;
afterEach(async () => {
  await built?.app.close();
  built = undefined;
});

async function build(): Promise<TestApp> {
  built = await buildTestApp();
  return built;
}

describe('loggerOptions', () => {
  it('uses Cloud Logging severity names', () => {
    expect(Severity).toEqual({
      Default: 'DEFAULT',
      Debug: 'DEBUG',
      Info: 'INFO',
      Warning: 'WARNING',
      Error: 'ERROR',
      Critical: 'CRITICAL',
    });
  });

  it('uses the configured level and Cloud Logging field names', () => {
    const options = loggerOptions(loadConfig({ GCP_PROJECT_ID: 'p', LOG_LEVEL: 'warn' }));
    expect(options.level).toBe('warn');
    expect(options.messageKey).toBe('message');
    const level = options.formatters?.level;
    expect(level?.('info', 30)).toEqual({ severity: 'INFO' });
    expect(level?.('warn', 40)).toEqual({ severity: 'WARNING' });
    expect(level?.('error', 50)).toEqual({ severity: 'ERROR' });
    expect(level?.('fatal', 60)).toEqual({ severity: 'CRITICAL' });
    expect(level?.('debug', 20)).toEqual({ severity: 'DEBUG' });
  });
});

describe('request logging', () => {
  it('writes one line per request with only method, route, status, and latency', async () => {
    t = await build();
    await t.app.inject({ method: 'GET', url: '/health?lat=41.8781&lng=-87.6298' });

    const entries = t.logs.requestEntries();
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry).toMatchObject({
      severity: 'INFO',
      event: 'request',
      method: 'GET',
      route: '/health',
      statusCode: 200,
    });
    expect(Number.isInteger(entry?.latencyMs)).toBe(true);
  });

  it('logs unmatched routes without the URL, query, or headers', async () => {
    t = await build();
    await t.app.inject({
      method: 'GET',
      url: '/v1/nowhere?lat=41.8781&lng=-87.6298&q=home',
      headers: { ...AUTH, 'x-forwarded-for': '203.0.113.9' },
    });

    expect(t.logs.requestEntries()).toEqual([
      expect.objectContaining({ route: 'unmatched', statusCode: 404, method: 'GET' }),
    ]);
    for (const forbidden of [
      '41.87',
      '-87.6',
      'lat=',
      '?',
      'nowhere',
      'home',
      VALID_TOKEN,
      '203.0.113.9',
    ]) {
      expect(t.logs.text).not.toContain(forbidden);
    }
  });

  it('keeps coordinates, tokens, and IPs out of logs on every station path', async () => {
    const failing = {
      read: () => Promise.reject(new StationRepositoryError('read failed near 41.8781,-87.6298')),
    };
    const requests: [string, Record<string, string>, string, number][] = [
      [
        '/v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup',
        AUTH,
        '/v1/stations/nearby',
        200,
      ],
      [
        '/v1/stations/nearby?lat=241.8781&lng=-87.6298&mode=pickup',
        AUTH,
        '/v1/stations/nearby',
        400,
      ],
      ['/v1/stations/1001?mode=dropoff&min=3', AUTH, '/v1/stations/:id', 200],
      ['/v1/stations/1001', { 'x-firebase-appcheck': 'forged-41.8781' }, '/v1/stations/:id', 401],
    ];
    t = await build();
    for (const [url, headers, ,] of requests) {
      await t.app.inject({
        method: 'GET',
        url,
        headers: { ...headers, 'x-forwarded-for': '203.0.113.9' },
      });
    }
    expect(t.logs.requestEntries().map((e) => [e.route, e.statusCode])).toEqual(
      requests.map(([, , route, status]) => [route, status]),
    );

    const broken = await buildTestApp({ stationRepository: failing });
    await broken.app.inject({
      method: 'GET',
      url: '/v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup',
      headers: AUTH,
    });
    await broken.app.close();
    expect(broken.logs.requestEntries()).toEqual([
      expect.objectContaining({ route: '/v1/stations/nearby', statusCode: 503 }),
    ]);

    for (const text of [t.logs.text, broken.logs.text]) {
      for (const forbidden of [
        '41.87',
        '-87.6',
        'lat=',
        '?',
        'forged',
        VALID_TOKEN,
        '203.0.113.9',
      ]) {
        expect(text).not.toContain(forbidden);
      }
    }
  });

  it('answers unexpected failures with INTERNAL_ERROR and logs only the error type and message', async () => {
    const corrupt = makeSnapshot([makeStation({ id: '1001', lastReported: Number.NaN })]);
    t = await buildTestApp({ snapshot: corrupt });
    built = t;
    const res = await t.app.inject({ method: 'GET', url: '/v1/stations/1001', headers: AUTH });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(t.logs.entries().find((e) => e.event === 'unhandled_error')).toEqual(
      expect.objectContaining({ severity: 'ERROR', errorType: 'RangeError' }),
    );
    expect(t.logs.text).not.toContain('stack');
  });

  it('keeps a marker in an unexpected exception out of the response and the logs', async () => {
    const marker = 'qid-search-marker';
    t = await buildTestApp({
      maps: {
        name: MapsProviderKind.Fake,
        search: () => Promise.reject(new Error(`upstream ${marker} q=home lat=41.8781`)),
        directions: () => Promise.reject(new Error(marker)),
      },
    });
    built = t;
    const res = await t.app.inject({
      method: 'GET',
      url: '/v1/places/search?q=home&near=41.8781,-87.6298',
      headers: AUTH,
    });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(res.body).not.toContain(marker);
    expect(t.logs.text).not.toContain(marker);
    expect(t.logs.text).not.toContain('41.87');
    expect(t.logs.text).not.toContain('upstream');
    expect(t.logs.entries().find((entry) => entry.event === 'unhandled_error')).toEqual(
      expect.objectContaining({
        severity: 'ERROR',
        event: 'unhandled_error',
        errorType: 'Error',
      }),
    );
  });
});
