import { afterEach, describe, expect, it } from 'vitest';

import {
  AUTH,
  StaticAppCheckVerifier,
  VALID_TOKEN,
  buildTestApp,
  type TestApp,
} from './helpers.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.app.close();
  t = undefined;
});

const LIMIT = 60;

async function build(): Promise<TestApp> {
  t = await buildTestApp();
  return t;
}

function getStation(
  app: TestApp['app'],
  forwardedFor: string,
  headers: Record<string, string> = AUTH,
) {
  return app.inject({
    method: 'GET',
    url: '/v1/stations/1001',
    headers: { ...headers, 'x-forwarded-for': forwardedFor },
  });
}

async function exhaust(app: TestApp['app'], forwardedFor: string): Promise<void> {
  for (let i = 0; i < LIMIT; i += 1) {
    expect((await getStation(app, forwardedFor)).statusCode).toBe(200);
  }
}

describe('rate limiting', () => {
  it('gives 429 RATE_LIMITED on the 61st /v1 request in a minute from one IP', async () => {
    const { app } = await build();
    await exhaust(app, '198.51.100.1');
    const res = await getStation(app, '198.51.100.1');
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('keys on the last X-Forwarded-For hop, which Cloud Run appends', async () => {
    const { app } = await build();
    await exhaust(app, '203.0.113.7, 198.51.100.1');
    expect((await getStation(app, '203.0.113.8, 198.51.100.1')).statusCode).toBe(429);
    expect((await getStation(app, '198.51.100.1')).statusCode).toBe(429);
    expect((await getStation(app, '203.0.113.7, 198.51.100.2')).statusCode).toBe(200);
  });

  it('counts requests without a valid token and stops them before verification', async () => {
    const appCheck = new StaticAppCheckVerifier([VALID_TOKEN]);
    t = await buildTestApp({ appCheck });
    const { app } = t;
    for (let i = 0; i < LIMIT; i += 1) {
      expect((await getStation(app, '198.51.100.3', {})).statusCode).toBe(401);
    }
    expect((await getStation(app, '198.51.100.3')).statusCode).toBe(429);
    expect(appCheck.verified).toEqual([]);
  });

  it('does not limit /healthz', async () => {
    const { app } = await build();
    await exhaust(app, '198.51.100.4');
    for (let i = 0; i < LIMIT + 5; i += 1) {
      const res = await app.inject({
        method: 'GET',
        url: '/healthz',
        headers: { 'x-forwarded-for': '198.51.100.4' },
      });
      expect(res.statusCode).toBe(200);
    }
  });
});
