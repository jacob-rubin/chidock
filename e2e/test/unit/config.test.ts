import { describe, expect, it } from 'vitest';

import { DeployedConfigError, loadDeployedConfig } from '../../src/config.js';
import { E2eFailure, FailureCode } from '../../src/failure.js';
import { caughtSync, expectNoLeaks } from './helpers.js';

const VALID = {
  API_URL: 'https://chidock-api-abc123-uc.a.run.app',
  GCP_PROJECT_ID: 'chidock-dev-0a1b',
  CLOUD_RUN_LOCATION: 'us-central1',
  FIREBASE_IOS_APP_ID: '1:123456789:ios:abcdef',
  SMOKE_SERVICE_ACCOUNT: 'appcheck-smoke@chidock-dev-0a1b.iam.gserviceaccount.com',
  APP_VERSION: '0123456789abcdef0123456789abcdef01234567',
};

function rejection(env: Record<string, string | undefined>): DeployedConfigError {
  const error = caughtSync(() => loadDeployedConfig(env));
  expect(error).toBeInstanceOf(DeployedConfigError);
  return error as DeployedConfigError;
}

describe('loadDeployedConfig', () => {
  it('returns the validated deployed configuration', () => {
    expect(loadDeployedConfig(VALID)).toEqual({
      apiUrl: new URL(VALID.API_URL),
      projectId: VALID.GCP_PROJECT_ID,
      appVersion: VALID.APP_VERSION,
      appCheck: {
        appId: VALID.FIREBASE_IOS_APP_ID,
        projectId: VALID.GCP_PROJECT_ID,
        serviceAccount: VALID.SMOKE_SERVICE_ACCOUNT,
      },
    });
  });

  it.each(Object.keys(VALID))('rejects a missing or empty %s', (name) => {
    for (const value of [undefined, '', '  ']) {
      const error = rejection({ ...VALID, [name]: value });
      expect(error).toBeInstanceOf(E2eFailure);
      expect(error.message).toBe(FailureCode.ConfigInvalid);
      expect(error.variables).toEqual([name]);
    }
  });

  it.each([
    ['API_URL', 'http://chidock-api-abc123-uc.a.run.app'],
    ['API_URL', 'not a url'],
    ['APP_VERSION', '0123456'],
    ['APP_VERSION', '0123456789ABCDEF0123456789ABCDEF01234567'],
    ['CLOUD_RUN_LOCATION', 'us-east1'],
  ])('rejects %s with an invalid value', (name, value) => {
    expect(rejection({ ...VALID, [name]: value }).variables).toEqual([name]);
  });

  it('names every invalid variable and never includes values', () => {
    const error = rejection({
      ...VALID,
      API_URL: 'http://41.8781.example/v1/trip?q=navy',
      APP_VERSION: 'TOKEN-SENTINEL-1234',
    });
    expect(error.variables).toEqual(['API_URL', 'APP_VERSION']);
    expectNoLeaks(JSON.stringify({ ...error, message: error.message, stack: error.stack }));
  });
});
