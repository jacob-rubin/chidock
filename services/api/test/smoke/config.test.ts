import { describe, expect, it } from 'vitest';

import { SmokeConfigError, loadSmokeConfig } from '../../scripts/smoke/config.js';
import { API_URL, MINT_CONFIG } from './fixtures.js';

const APP_CHECK_ENV = {
  API_URL,
  FIREBASE_IOS_APP_ID: MINT_CONFIG.appId,
  GCP_PROJECT_ID: MINT_CONFIG.projectId,
  SMOKE_SERVICE_ACCOUNT: MINT_CONFIG.serviceAccount,
};

function configError(env: Record<string, string | undefined>): SmokeConfigError {
  try {
    loadSmokeConfig(env);
  } catch (error) {
    if (error instanceof SmokeConfigError) return error;
    throw error;
  }
  throw new Error('expected a SmokeConfigError');
}

describe('loadSmokeConfig', () => {
  it('expects App Check by default and reads the minting settings', () => {
    const config = loadSmokeConfig(APP_CHECK_ENV);

    expect(config.apiUrl.href).toBe('https://chidock-api-abc123-uc.a.run.app/');
    expect(config.appCheck).toEqual({
      appId: '1:123456789:ios:abcdef',
      projectId: 'chidock-dev-1a2b',
      serviceAccount: 'appcheck-smoke@chidock-dev-1a2b.iam.gserviceaccount.com',
    });
    expect(config.maxSnapshotAgeSeconds).toBe(600);
  });

  it('needs only API_URL when App Check is explicitly off', () => {
    const config = loadSmokeConfig({
      API_URL: 'http://localhost:8080',
      SMOKE_EXPECT_APP_CHECK: 'false',
    });

    expect(config.appCheck).toBeNull();
    expect(config.apiUrl.origin).toBe('http://localhost:8080');
  });

  it('requires the app ID, project, and signer when App Check is expected', () => {
    const error = configError({ API_URL: APP_CHECK_ENV.API_URL });

    expect(error.message).toBe(
      'Invalid or missing configuration: FIREBASE_IOS_APP_ID, GCP_PROJECT_ID, SMOKE_SERVICE_ACCOUNT',
    );
  });

  it('treats empty variables as unset', () => {
    const error = configError({
      ...APP_CHECK_ENV,
      FIREBASE_IOS_APP_ID: '',
      SMOKE_SERVICE_ACCOUNT: '',
    });

    expect(error.message).toBe(
      'Invalid or missing configuration: FIREBASE_IOS_APP_ID, SMOKE_SERVICE_ACCOUNT',
    );
  });

  it('requires an http(s) API_URL and never echoes its value', () => {
    expect(configError({ ...APP_CHECK_ENV, API_URL: undefined }).message).toBe(
      'Invalid or missing configuration: API_URL',
    );
    const error = configError({ ...APP_CHECK_ENV, API_URL: 'ftp://files.example/secret-path' });
    expect(error.message).toBe('Invalid or missing configuration: API_URL');
    expect(error.message).not.toContain('secret-path');
  });

  it('reads a custom maximum snapshot age and rejects invalid ones', () => {
    expect(
      loadSmokeConfig({ ...APP_CHECK_ENV, SMOKE_MAX_SNAPSHOT_AGE_SECONDS: '120' })
        .maxSnapshotAgeSeconds,
    ).toBe(120);
    for (const value of ['0', '-5', '1.5', 'soon']) {
      expect(configError({ ...APP_CHECK_ENV, SMOKE_MAX_SNAPSHOT_AGE_SECONDS: value }).message).toBe(
        'Invalid or missing configuration: SMOKE_MAX_SNAPSHOT_AGE_SECONDS',
      );
    }
  });

  it('waits for new data only when asked and rejects invalid waits', () => {
    expect(loadSmokeConfig(APP_CHECK_ENV).newDataTimeoutSeconds).toBeUndefined();
    expect(
      loadSmokeConfig({ ...APP_CHECK_ENV, SMOKE_WAIT_FOR_NEW_DATA_SECONDS: '300' })
        .newDataTimeoutSeconds,
    ).toBe(300);
    expect(configError({ ...APP_CHECK_ENV, SMOKE_WAIT_FOR_NEW_DATA_SECONDS: '0' }).message).toBe(
      'Invalid or missing configuration: SMOKE_WAIT_FOR_NEW_DATA_SECONDS',
    );
  });

  it('rejects an SMOKE_EXPECT_APP_CHECK value other than true or false', () => {
    expect(configError({ ...APP_CHECK_ENV, SMOKE_EXPECT_APP_CHECK: 'yes' }).message).toBe(
      'Invalid or missing configuration: SMOKE_EXPECT_APP_CHECK',
    );
  });
});
