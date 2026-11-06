import { afterEach, describe, expect, it } from 'vitest';

import { buildTestApp, type TestApp } from './helpers.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.app.close();
  t = undefined;
});

describe('health check', () => {
  it.each(['/health', '/healthz'])(
    '%s returns ok and the version without a token or a snapshot',
    async (url) => {
      t = await buildTestApp({ snapshot: null });
      const res = await t.app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ ok: true, version: 'test-version' });
    },
  );
});

describe('unknown routes', () => {
  it.each(['/nope', '/v1/nope', '/v1/stations'])('%s gives 404 NOT_FOUND', async (url) => {
    t = await buildTestApp();
    const res = await t.app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.json()).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });
});
