import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import config, { createAppConfig, resolveExtra, resolveGoogleServicesFile } from '../../app.config';

const DEV_API_URL = 'https://chidock-api-3ywymqha3a-uc.a.run.app';
const noFiles = () => false;

describe('Expo app config', () => {
  test('uses the Firebase-registered iOS bundle identifier', () => {
    expect(config.ios?.bundleIdentifier).toBe('com.jacobrubin.chidock');
  });

  test('is dark-only and iOS-only', () => {
    expect(config.userInterfaceStyle).toBe('dark');
    expect(config.platforms).toEqual(['ios']);
  });

  test('sets the iOS deployment target and the dynamic frameworks React Native Firebase needs', () => {
    expect(config.plugins ?? []).toContainEqual([
      'expo-build-properties',
      { ios: { deploymentTarget: '18.4', useFrameworks: 'dynamic' } },
    ]);
  });

  test('registers the React Native Firebase config plugins', () => {
    expect(config.plugins ?? []).toEqual(
      expect.arrayContaining(['@react-native-firebase/app', '@react-native-firebase/app-check']),
    );
  });

  test('points at a Google services file for this bundle identifier', () => {
    const file = path.resolve(__dirname, '../..', config.ios?.googleServicesFile ?? '');
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toMatch(
      /<key>BUNDLE_ID<\/key>\s*<string>com\.jacobrubin\.chidock<\/string>/,
    );
  });
});

describe('resolveExtra', () => {
  test('defaults to development against the dev API', () => {
    expect(resolveExtra({})).toEqual({ appEnv: 'development', apiBaseUrl: DEV_API_URL });
  });

  test('uses API_BASE_URL when set', () => {
    expect(resolveExtra({ API_BASE_URL: 'http://localhost:8080' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: 'http://localhost:8080',
    });
  });

  test('requires API_BASE_URL for production builds', () => {
    expect(() => resolveExtra({ APP_ENV: 'production' })).toThrow(
      'API_BASE_URL is required for production builds',
    );
    expect(
      resolveExtra({ APP_ENV: 'production', API_BASE_URL: 'https://api.example.test' }),
    ).toEqual({ appEnv: 'production', apiBaseUrl: 'https://api.example.test' });
  });

  test('rejects an unknown APP_ENV', () => {
    expect(() => resolveExtra({ APP_ENV: 'staging' })).toThrow('APP_ENV');
  });
});

describe('resolveGoogleServicesFile', () => {
  test('prefers GOOGLE_SERVICE_INFO_PLIST', () => {
    expect(
      resolveGoogleServicesFile({ GOOGLE_SERVICE_INFO_PLIST: '/eas/secret.plist' }, () => true),
    ).toBe('/eas/secret.plist');
  });

  test('uses the environment file when it exists', () => {
    const exists = () => true;
    expect(resolveGoogleServicesFile({}, exists)).toBe('./firebase/dev/GoogleService-Info.plist');
    expect(
      resolveGoogleServicesFile({ APP_ENV: 'production', API_BASE_URL: 'https://x.test' }, exists),
    ).toBe('./firebase/prod/GoogleService-Info.plist');
  });

  test('falls back to the placeholder', () => {
    expect(resolveGoogleServicesFile({}, noFiles)).toBe(
      './firebase/placeholder/GoogleService-Info.plist',
    );
  });
});

describe('createAppConfig', () => {
  test('development builds may call a local API and carry the resolved extra', () => {
    const dev = createAppConfig({}, noFiles);
    expect(dev.ios?.infoPlist?.NSAppTransportSecurity).toEqual({ NSAllowsLocalNetworking: true });
    expect(dev.extra).toEqual({ appEnv: 'development', apiBaseUrl: DEV_API_URL });
    expect(dev.ios?.googleServicesFile).toBe('./firebase/placeholder/GoogleService-Info.plist');
  });

  test('production builds do not allow local networking', () => {
    const prod = createAppConfig(
      { APP_ENV: 'production', API_BASE_URL: 'https://x.test' },
      noFiles,
    );
    expect(prod.ios?.infoPlist?.NSAppTransportSecurity).toBeUndefined();
    expect(prod.extra).toEqual({ appEnv: 'production', apiBaseUrl: 'https://x.test' });
  });
});
