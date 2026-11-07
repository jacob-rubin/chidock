import { LOOP, offsetMeters } from '@chidock/shared/testing';
import newman from 'newman';
import { afterEach, describe, expect, it } from 'vitest';

import { PostmanTarget, runPostman, type EnvVar } from '../../postman/run.js';
import { AllowAllAppCheckVerifier } from '../../src/appCheck.js';
import { buildTestApp, VALID_TOKEN, type TestApp, type TestAppOptions } from '../helpers.js';

// At fixture station 1007, so the trip picks distinct stations and the outcome is ok.
const DESTINATION = offsetMeters(LOOP, 900, 0);
const POINTS: EnvVar[] = [
  { key: 'centerLat', value: String(LOOP.lat) },
  { key: 'centerLng', value: String(LOOP.lng) },
  { key: 'destLat', value: String(DESTINATION.lat) },
  { key: 'destLng', value: String(DESTINATION.lng) },
];

let running: TestApp | undefined;

afterEach(async () => {
  await running?.app.close();
  running = undefined;
});

async function runCollection(appOptions: TestAppOptions, overrides: EnvVar[]) {
  running = await buildTestApp(appOptions);
  const address = await running.app.listen({ host: '127.0.0.1', port: 0 });
  const lines: string[] = [];
  const code = await runPostman(
    PostmanTarget.Local,
    { API_URL: address },
    {
      write: (line) => lines.push(line),
      newmanRun: (options) =>
        newman.run({
          ...options,
          envVar: [...(options.envVar as EnvVar[]), ...POINTS, ...overrides],
        }),
    },
  );
  return { code, lines };
}

describe('Postman collection against the API', () => {
  it('passes with App Check off', async () => {
    const { code, lines } = await runCollection(
      { env: { APP_CHECK_ENFORCED: 'false' }, appCheck: new AllowAllAppCheckVerifier() },
      [],
    );
    expect(lines.filter((line) => line.startsWith('FAIL'))).toEqual([]);
    expect(lines.at(-1)).toMatch(/^postman local: 11 requests, \d+ assertions, 0 failed$/);
    expect(lines).toContain('PASS No App Check token (200)');
    expect(code).toBe(0);
  }, 30_000);

  it('passes with App Check enforced and a valid token', async () => {
    const { code, lines } = await runCollection({ env: { APP_CHECK_ENFORCED: 'true' } }, [
      { key: 'appCheckToken', value: VALID_TOKEN },
      { key: 'appCheckEnforced', value: 'true' },
    ]);
    expect(lines.filter((line) => line.startsWith('FAIL'))).toEqual([]);
    expect(lines.at(-1)).toMatch(/^postman local: 11 requests, \d+ assertions, 0 failed$/);
    expect(lines).toContain('PASS No App Check token (401)');
    expect(code).toBe(0);
  }, 30_000);
});
