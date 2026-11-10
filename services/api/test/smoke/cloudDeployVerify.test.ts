import { describe, expect, it, vi } from 'vitest';

import { SAFE_REPORTER_LINE } from '../../../../e2e/src/reporter.js';
import {
  SAFE_E2E_LINE,
  runCloudDeployVerification,
  type E2eResult,
  type VerifyDeps,
} from '../../scripts/cloudDeployVerify.js';
import { API_URL, MINT_CONFIG } from './fixtures.js';

const SHA = '0123456789abcdef0123456789abcdef01234567';
const JOB = 'projects/chidock-dev-1a2b/locations/us-central1/jobs/station-refresh';

const DEV_ENV = {
  CLOUD_RUN_PROJECT: MINT_CONFIG.projectId,
  CLOUD_RUN_LOCATION: 'us-central1',
  CLOUD_RUN_SERVICE_URLS: API_URL,
  CLOUD_DEPLOY_TARGET: 'chidock-dev',
  CLOUD_DEPLOY_RELEASE: `chidock-${SHA}`,
  FIREBASE_IOS_APP_ID: MINT_CONFIG.appId,
  SMOKE_SERVICE_ACCOUNT: MINT_CONFIG.serviceAccount,
};
const PROD_ENV = { ...DEV_ENV, CLOUD_DEPLOY_TARGET: 'chidock-prod' };

const PASSING_E2E: E2eResult = {
  exitCode: 0,
  lines: ['PASS refresh-and-snapshot', 'PASS trip'],
};

function fakes(overrides: Partial<VerifyDeps> = {}) {
  const order: string[] = [];
  const lines: string[] = [];
  const deps = {
    runRefreshJob: vi.fn(async (_job: string) => {
      order.push('refresh');
    }),
    runSmoke: vi.fn(async (_env: Record<string, string>) => {
      order.push('smoke');
      return 0;
    }),
    runE2e: vi.fn(async (_env: Record<string, string>) => {
      order.push('e2e');
      return PASSING_E2E;
    }),
    write: (line: string) => lines.push(line),
    ...overrides,
  };
  return { deps, order, lines };
}

describe('runCloudDeployVerification', () => {
  it('runs refresh, smoke, then e2e in dev', async () => {
    const { deps, order, lines } = fakes();

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(0);

    expect(order).toEqual(['refresh', 'smoke', 'e2e']);
    expect(deps.runRefreshJob).toHaveBeenCalledExactlyOnceWith(JOB);
    expect(lines).toEqual(['PASS refresh', 'PASS refresh-and-snapshot', 'PASS trip']);
  });

  it('maps Cloud Run values into smoke settings and forces App Check', async () => {
    const { deps } = fakes();

    await runCloudDeployVerification(DEV_ENV, deps);

    expect(deps.runSmoke).toHaveBeenCalledExactlyOnceWith({
      API_URL,
      GCP_PROJECT_ID: MINT_CONFIG.projectId,
      FIREBASE_IOS_APP_ID: MINT_CONFIG.appId,
      SMOKE_SERVICE_ACCOUNT: MINT_CONFIG.serviceAccount,
      SMOKE_EXPECT_APP_CHECK: 'true',
      SMOKE_MAX_SNAPSHOT_AGE_SECONDS: '600',
    });
  });

  it('passes the EP-12 inputs and the release commit to e2e', async () => {
    const { deps } = fakes();

    await runCloudDeployVerification(DEV_ENV, deps);

    expect(deps.runE2e).toHaveBeenCalledExactlyOnceWith({
      API_URL,
      GCP_PROJECT_ID: MINT_CONFIG.projectId,
      CLOUD_RUN_LOCATION: 'us-central1',
      FIREBASE_IOS_APP_ID: MINT_CONFIG.appId,
      SMOKE_SERVICE_ACCOUNT: MINT_CONFIG.serviceAccount,
      APP_VERSION: SHA,
    });
  });

  it('never runs e2e in prod', async () => {
    const { deps, order, lines } = fakes();

    await expect(runCloudDeployVerification(PROD_ENV, deps)).resolves.toBe(0);

    expect(order).toEqual(['refresh', 'smoke']);
    expect(deps.runE2e).not.toHaveBeenCalled();
    expect(lines).toEqual(['PASS refresh']);
  });

  it.each([
    ['CLOUD_RUN_PROJECT'],
    ['CLOUD_RUN_LOCATION'],
    ['CLOUD_RUN_SERVICE_URLS'],
    ['CLOUD_DEPLOY_TARGET'],
    ['CLOUD_DEPLOY_RELEASE'],
    ['FIREBASE_IOS_APP_ID'],
    ['SMOKE_SERVICE_ACCOUNT'],
  ])('fails before refresh when %s is missing', async (name) => {
    const { deps, order, lines } = fakes();
    const env: Record<string, string | undefined> = { ...DEV_ENV, [name]: '' };

    await expect(runCloudDeployVerification(env, deps)).resolves.toBe(1);

    expect(order).toEqual([]);
    expect(lines).toEqual([`FAIL config: invalid or missing ${name}`]);
  });

  it.each([
    [
      'multiple service URLs',
      { CLOUD_RUN_SERVICE_URLS: `${API_URL},${API_URL}` },
      'CLOUD_RUN_SERVICE_URLS',
    ],
    [
      'a non-HTTPS service URL',
      { CLOUD_RUN_SERVICE_URLS: 'http://example.test' },
      'CLOUD_RUN_SERVICE_URLS',
    ],
    ['an unknown target', { CLOUD_DEPLOY_TARGET: 'chidock-staging' }, 'CLOUD_DEPLOY_TARGET'],
    [
      'a malformed release SHA',
      { CLOUD_DEPLOY_RELEASE: 'chidock-0123abc' },
      'CLOUD_DEPLOY_RELEASE',
    ],
    [
      'an uppercase release SHA',
      { CLOUD_DEPLOY_RELEASE: `chidock-${SHA.toUpperCase()}` },
      'CLOUD_DEPLOY_RELEASE',
    ],
  ])('rejects %s without leaking its value', async (_case, override, name) => {
    const { deps, order, lines } = fakes();

    await expect(runCloudDeployVerification({ ...DEV_ENV, ...override }, deps)).resolves.toBe(1);

    expect(order).toEqual([]);
    expect(lines).toEqual([`FAIL config: invalid or missing ${name}`]);
  });

  it('names every invalid variable once', async () => {
    const { deps, lines } = fakes();

    await runCloudDeployVerification({ CLOUD_DEPLOY_TARGET: 'chidock-prod' }, deps);

    expect(lines).toEqual([
      'FAIL config: invalid or missing CLOUD_RUN_PROJECT, CLOUD_RUN_LOCATION, CLOUD_RUN_SERVICE_URLS, CLOUD_DEPLOY_RELEASE, FIREBASE_IOS_APP_ID, SMOKE_SERVICE_ACCOUNT',
    ]);
  });

  it('stops before smoke when refresh fails, reporting only the error kind', async () => {
    const failure = Object.assign(new Error(`execution failed for ${API_URL}`), { code: 9 });
    const { deps, order, lines } = fakes({
      runRefreshJob: vi.fn(async () => {
        throw failure;
      }),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(1);

    expect(order).toEqual([]);
    expect(deps.runSmoke).not.toHaveBeenCalled();
    expect(lines).toEqual(['FAIL refresh: Error (code 9)']);
  });

  it('stops before e2e when smoke fails', async () => {
    const { deps, order } = fakes({
      runSmoke: vi.fn(async () => 1),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(1);

    expect(order).toEqual(['refresh']);
    expect(deps.runE2e).not.toHaveBeenCalled();
  });

  it('fails dev verification when e2e fails', async () => {
    const { deps, lines } = fakes({
      runE2e: vi.fn(async () => ({
        exitCode: 1,
        lines: ['PASS health-and-version', 'FAIL trip: UNEXPECTED_STATUS'],
      })),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(1);

    expect(lines).toEqual([
      'PASS refresh',
      'PASS health-and-version',
      'FAIL trip: UNEXPECTED_STATUS',
    ]);
  });

  it('reports a generic e2e failure when the child prints no safe failure line', async () => {
    const { deps, lines } = fakes({
      runE2e: vi.fn(async () => ({ exitCode: 1, lines: ['Error: boom at https://x.test'] })),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(1);

    expect(lines).toEqual(['PASS refresh', 'FAIL e2e: suite failed']);
  });

  it('fails when e2e prints a failure but exits zero', async () => {
    const { deps } = fakes({
      runE2e: vi.fn(async () => ({ exitCode: 0, lines: ['FAIL trip'] })),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(1);
  });

  it('forwards only safe reporter lines from e2e', async () => {
    const { deps, lines } = fakes({
      runE2e: vi.fn(async () => ({
        exitCode: 0,
        lines: [
          ' RUN  v5.0.5 /workspace/e2e',
          'PASS nearby-stations',
          'AssertionError: expected 41.8781,-87.6298 to equal navy pier',
          `GET ${API_URL}/v1/places/search?q=navy 200`,
          'PASS place-search',
          '    at Object.<anonymous> (/workspace/e2e/test/deployed/api.test.ts:12:3)',
          'PASS trip: extra',
        ],
      })),
    });

    await expect(runCloudDeployVerification(DEV_ENV, deps)).resolves.toBe(0);

    expect(lines).toEqual(['PASS refresh', 'PASS nearby-stations', 'PASS place-search']);
    for (const line of lines) expect(line).not.toMatch(/41\.8|87\.6|navy|http|run\.app|workspace/i);
  });

  it('uses the same line filter as the EP-12 reporter', () => {
    expect(SAFE_E2E_LINE.source).toBe(SAFE_REPORTER_LINE.source);
  });
});
