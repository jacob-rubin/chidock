import { LOOP } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { FirebaseAppCheckVerifier } from '../src/appCheck.js';
import type { StationRepository } from '../src/stations/repository.js';
import {
  StaticAppCheckVerifier,
  VALID_TOKEN,
  buildTestApp,
  type TestApp,
  type TestAppOptions,
} from './helpers.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.app.close();
  t = undefined;
});

const routes = [
  `/v1/stations/nearby?lat=${LOOP.lat}&lng=${LOOP.lng}&mode=pickup`,
  '/v1/stations/1001',
];

async function build(options: TestAppOptions = {}): Promise<TestApp> {
  t = await buildTestApp(options);
  return t;
}

function countingStore(): StationRepository & { reads: number } {
  const fail = () => {
    store.reads += 1;
    return Promise.reject(new Error('not called'));
  };
  const store = {
    reads: 0,
    read: fail,
    nearby: fail,
    byId: fail,
  };
  return store;
}

describe('App Check enforcement on /v1', () => {
  it.each(routes)('%s without a token gives 401 APP_CHECK_REQUIRED', async (url) => {
    const store = countingStore();
    const appCheck = new StaticAppCheckVerifier([VALID_TOKEN]);
    const { app } = await build({ stationRepository: store, appCheck });
    for (const headers of [{}, { 'x-firebase-appcheck': '' }]) {
      const res = await app.inject({ method: 'GET', url, headers });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({
        error: { code: 'APP_CHECK_REQUIRED', message: expect.any(String) },
      });
    }
    expect(appCheck.verified).toEqual([]);
    expect(store.reads).toBe(0);
  });

  it.each(routes)('%s with a wrong token gives 401 APP_CHECK_INVALID', async (url) => {
    const store = countingStore();
    const { app } = await build({ stationRepository: store });
    const res = await app.inject({
      method: 'GET',
      url,
      headers: { 'x-firebase-appcheck': 'forged' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('APP_CHECK_INVALID');
    expect(store.reads).toBe(0);
  });

  it.each(routes)('%s with a valid token gives 200', async (url) => {
    const { app } = await build();
    const res = await app.inject({
      method: 'GET',
      url,
      headers: { 'X-Firebase-AppCheck': VALID_TOKEN },
    });
    expect(res.statusCode).toBe(200);
  });

  it('checks the token before validating the query', async () => {
    const { app } = await build();
    const res = await app.inject({ method: 'GET', url: '/v1/stations/nearby?lat=999' });
    expect(res.json().error.code).toBe('APP_CHECK_REQUIRED');
  });

  it('never asks for a token on /health', async () => {
    const { app } = await build();
    expect((await app.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200);
  });

  it('logs no startup warning when enforced', async () => {
    const { logs } = await build();
    expect(logs.entries().filter((e) => e.severity === 'WARNING')).toEqual([]);
  });
});

describe('App Check disabled', () => {
  it.each(routes)('%s needs no token', async (url) => {
    const appCheck = new StaticAppCheckVerifier([]);
    const { app } = await build({ env: { APP_CHECK_ENFORCED: 'false' }, appCheck });
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(200);
    expect(appCheck.verified).toEqual([]);
  });

  it('logs one WARNING at startup', async () => {
    const { logs } = await build({ env: { APP_CHECK_ENFORCED: 'false' } });
    expect(logs.entries().filter((e) => e.severity === 'WARNING')).toEqual([
      expect.objectContaining({ event: 'app_check_disabled' }),
    ]);
  });
});

describe('FirebaseAppCheckVerifier', () => {
  it('accepts a token that verifies', async () => {
    const client = { verifyToken: async () => ({ appId: 'app', token: {} as never }) };
    expect(await new FirebaseAppCheckVerifier('demo-chidock', client).verify('t')).toBe(true);
  });

  it('rejects a token that fails verification', async () => {
    const client = { verifyToken: () => Promise.reject(new Error('expired')) };
    expect(await new FirebaseAppCheckVerifier('demo-chidock', client).verify('t')).toBe(false);
  });

  it('initializes firebase-admin eagerly and rejects a malformed token', async () => {
    const verifier = new FirebaseAppCheckVerifier('demo-chidock');
    expect(await verifier.verify('not-a-jwt')).toBe(false);
    expect(await new FirebaseAppCheckVerifier('demo-chidock').verify('not-a-jwt')).toBe(false);
  });
});
