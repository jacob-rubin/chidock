import { describe, expect, expectTypeOf, it } from 'vitest';

import { DatabaseAuth } from '@chidock/shared/db';

import {
  ConfigError,
  LogLevel,
  MapsProviderKind,
  loadConfig,
  loadDatabaseConfig,
} from '../src/config.js';

describe('loadConfig', () => {
  it('accepts the MAPS_PROVIDER and LOG_LEVEL values', () => {
    expect(MapsProviderKind).toEqual({ Fake: 'fake', Apple: 'apple' });
    expect(LogLevel).toEqual({
      Fatal: 'fatal',
      Error: 'error',
      Warn: 'warn',
      Info: 'info',
      Debug: 'debug',
      Trace: 'trace',
      Silent: 'silent',
    });
  });

  it('applies defaults', () => {
    const config = loadConfig({ GCP_PROJECT_ID: 'demo-chidock' });
    expect(config).toEqual({
      PORT: 8080,
      GCP_PROJECT_ID: 'demo-chidock',
      APP_CHECK_ENFORCED: true,
      MAPS_PROVIDER: 'fake',
      APP_VERSION: 'dev',
      LOG_LEVEL: 'info',
    });
  });

  it('parses explicit values', () => {
    const config = loadConfig({
      PORT: '9090',
      APP_CHECK_ENFORCED: 'false',
      APP_VERSION: '1.2.3',
      LOG_LEVEL: 'debug',
    });
    expect(config).toMatchObject({
      PORT: 9090,
      APP_CHECK_ENFORCED: false,
      APP_VERSION: '1.2.3',
      LOG_LEVEL: 'debug',
    });
  });

  it('treats empty strings as unset', () => {
    const config = loadConfig({ APP_CHECK_ENFORCED: '', GCP_PROJECT_ID: 'p', PORT: '' });
    expect(config.APP_CHECK_ENFORCED).toBe(true);
    expect(config.PORT).toBe(8080);
  });

  it('refuses to run on Cloud Run with App Check off, without echoing values', () => {
    const env = {
      K_SERVICE: 'chidock-api',
      APP_CHECK_ENFORCED: 'false',
      GCP_PROJECT_ID: 'secret-project-name',
    };
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow('App Check must be enforced on Cloud Run');
    const message = captureMessage(() => loadConfig(env));
    expect(message).not.toContain('chidock-api');
    expect(message).not.toContain('secret-project-name');
  });

  it('reports the Cloud Run guard before other configuration problems', () => {
    expect(() => loadConfig({ K_SERVICE: 'x', APP_CHECK_ENFORCED: 'false' })).toThrow(
      'App Check must be enforced on Cloud Run',
    );
  });

  it('runs on Cloud Run with App Check on', () => {
    const config = loadConfig({ K_SERVICE: 'chidock-api', GCP_PROJECT_ID: 'p' });
    expect(config.K_SERVICE).toBe('chidock-api');
  });

  it('requires GCP_PROJECT_ID only for enforced App Check', () => {
    expect(() => loadConfig({})).toThrow(/GCP_PROJECT_ID/);
    expect(() => loadConfig({ APP_CHECK_ENFORCED: 'false' })).not.toThrow();
  });

  it('requires all three Apple variables when MAPS_PROVIDER=apple', () => {
    const base = { GCP_PROJECT_ID: 'p', MAPS_PROVIDER: 'apple' };
    const message = captureMessage(() => loadConfig({ ...base, APPLE_MAPS_TEAM_ID: 'TEAM123' }));
    expect(message).toContain('APPLE_MAPS_KEY_ID');
    expect(message).toContain('APPLE_MAPS_KEY_SECRET');
    expect(message).not.toContain('APPLE_MAPS_TEAM_ID');
    expect(message).not.toContain('TEAM123');

    const config = loadConfig({
      ...base,
      APPLE_MAPS_TEAM_ID: 'TEAM123',
      APPLE_MAPS_KEY_ID: 'KEY123',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    expect(config.MAPS_PROVIDER).toBe('apple');
  });

  it('names invalid variables without their values', () => {
    const message = captureMessage(() =>
      loadConfig({ GCP_PROJECT_ID: 'p', PORT: 'not-a-port', APP_CHECK_ENFORCED: 'maybe' }),
    );
    expect(message).toContain('PORT');
    expect(message).toContain('APP_CHECK_ENFORCED');
    expect(message).not.toContain('not-a-port');
    expect(message).not.toContain('maybe');
  });

  it('names an unknown MAPS_PROVIDER without its value', () => {
    const message = captureMessage(() =>
      loadConfig({ GCP_PROJECT_ID: 'p', MAPS_PROVIDER: 'bogus-provider' }),
    );
    expect(message).toContain('MAPS_PROVIDER');
    expect(message).not.toContain('bogus-provider');
  });

  it('types the variables each mode requires as present', () => {
    const config = loadConfig({
      GCP_PROJECT_ID: 'p',
      MAPS_PROVIDER: 'apple',
      APPLE_MAPS_TEAM_ID: 'TEAM123',
      APPLE_MAPS_KEY_ID: 'KEY123',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    if (!config.APP_CHECK_ENFORCED || config.MAPS_PROVIDER !== MapsProviderKind.Apple) {
      throw new Error('expected enforced App Check with Apple Maps');
    }
    expectTypeOf(config.GCP_PROJECT_ID).toEqualTypeOf<string>();
    expectTypeOf(config.APPLE_MAPS_TEAM_ID).toEqualTypeOf<string>();
    expectTypeOf(config.APPLE_MAPS_KEY_ID).toEqualTypeOf<string>();
    expectTypeOf(config.APPLE_MAPS_KEY_SECRET).toEqualTypeOf<string>();
  });
});

describe('loadDatabaseConfig', () => {
  it('returns the database settings', () => {
    expect(loadDatabaseConfig({ DATABASE_URL: 'postgres://localhost/chidock' })).toEqual({
      auth: DatabaseAuth.Password,
      connectionString: 'postgres://localhost/chidock',
    });
  });

  it('reports invalid database settings as a ConfigError without their values', () => {
    const message = captureMessage(() =>
      loadDatabaseConfig({ DATABASE_URL: 'postgres://secret-host/chidock', K_SERVICE: 'api' }),
    );
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('secret-host');
  });
});

function captureMessage(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error('expected loadConfig to throw');
}
