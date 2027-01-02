import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import config, { createAppConfig, resolveExtra, resolveGoogleServicesFile } from '@/app.config';

const DEV_API_URL = 'https://chidock-api-3ywymqha3a-uc.a.run.app';
const PROD_API_URL = 'https://chidock-api-ir3vkikfoq-uc.a.run.app';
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
      { ios: { deploymentTarget: '26.0', useFrameworks: 'dynamic' } },
    ]);
  });

  test('uses the default Expo Router screen directory', () => {
    expect(config.plugins ?? []).toContain('expo-router');
  });

  test('registers the Expo status bar plugin', () => {
    expect(config.plugins ?? []).toContain('expo-status-bar');
  });

  test('registers the React Native Firebase config plugins', () => {
    expect(config.plugins ?? []).toEqual(
      expect.arrayContaining(['@react-native-firebase/app', '@react-native-firebase/app-check']),
    );
  });

  test('sets the app icon and splash screen assets', () => {
    expect(config.icon).toBe('./assets/icon.png');
    expect(existsSync(path.resolve(__dirname, '../..', 'assets/icon.png'))).toBe(true);
    expect(config.plugins ?? []).toContainEqual([
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#1C1F25' },
    ]);
    expect(existsSync(path.resolve(__dirname, '../..', 'assets/splash-icon.png'))).toBe(true);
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
    expect(resolveExtra({})).toEqual({
      appEnv: 'development',
      apiBaseUrl: DEV_API_URL,
      appCheckDebugToken: null,
    });
  });

  test('uses API_BASE_URL when set', () => {
    expect(resolveExtra({ API_BASE_URL: 'http://localhost:8080' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: 'http://localhost:8080',
      appCheckDebugToken: null,
    });
  });

  test('includes the debug token only in development builds', () => {
    expect(resolveExtra({ EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN: 'dev-token' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: DEV_API_URL,
      appCheckDebugToken: 'dev-token',
    });
    expect(resolveExtra({ EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN: '' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: DEV_API_URL,
      appCheckDebugToken: null,
    });
    expect(
      resolveExtra({ APP_ENV: 'production', EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN: 'dev-token' }),
    ).toEqual({
      appEnv: 'production',
      apiBaseUrl: PROD_API_URL,
      appCheckDebugToken: null,
    });
  });

  test('defaults to the production API and allows overriding API_BASE_URL', () => {
    expect(resolveExtra({ APP_ENV: 'production' })).toEqual({
      appEnv: 'production',
      apiBaseUrl: PROD_API_URL,
      appCheckDebugToken: null,
    });
    expect(
      resolveExtra({ APP_ENV: 'production', API_BASE_URL: 'https://api.example.test' }),
    ).toEqual({
      appEnv: 'production',
      apiBaseUrl: 'https://api.example.test',
      appCheckDebugToken: null,
    });
  });

  test('requires a non-empty API_BASE_URL when explicitly set to empty', () => {
    expect(() => resolveExtra({ APP_ENV: 'production', API_BASE_URL: '' })).toThrow(
      'API_BASE_URL is required for production builds',
    );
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
  test.each(['development', 'production'])(
    'turns off Firebase data collection in %s builds',
    (appEnv) => {
      const config = createAppConfig({ APP_ENV: appEnv }, noFiles);
      expect(config.ios?.infoPlist?.FirebaseDataCollectionDefaultEnabled).toBe(false);
    },
  );

  test('development builds may call a local API and carry the resolved extra', () => {
    const dev = createAppConfig({}, noFiles);
    expect(dev.ios?.infoPlist?.NSAppTransportSecurity).toEqual({ NSAllowsLocalNetworking: true });
    expect(dev.ios?.buildNumber).toBe('1');
    expect(dev.ios?.entitlements).toEqual({
      'com.apple.developer.devicecheck.appattest-environment': 'development',
    });
    expect(dev.extra).toEqual({
      appEnv: 'development',
      apiBaseUrl: DEV_API_URL,
      appCheckDebugToken: null,
    });
    expect(dev.ios?.googleServicesFile).toBe('./firebase/placeholder/GoogleService-Info.plist');
  });

  test('uses the fingerprint runtime version policy for OTA updates', () => {
    expect(config.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  test('disables OTA updates in development builds even when EAS_PROJECT_ID is set', () => {
    const dev = createAppConfig(
      { APP_ENV: 'development', EAS_PROJECT_ID: '11111111-2222-3333-4444-555555555555' },
      noFiles,
    );
    expect(dev.updates).toEqual({
      enabled: false,
      checkAutomatically: 'NEVER',
      fallbackToCacheTimeout: 0,
    });
    expect(dev.extra?.eas).toBeUndefined();
  });

  test('production builds disallow local networking and use the production App Attest entitlement', () => {
    const prod = createAppConfig(
      { APP_ENV: 'production', API_BASE_URL: 'https://x.test', IOS_BUILD_NUMBER: '42' },
      noFiles,
    );
    expect(prod.ios?.infoPlist?.NSAppTransportSecurity).toBeUndefined();
    expect(prod.ios?.buildNumber).toBe('42');
    // Apple closes a version once it is approved, so each release needs its own.
    expect(prod.version).toBe('1.0.42');
    expect(prod.ios?.entitlements).toEqual({
      'com.apple.developer.devicecheck.appattest-environment': 'production',
    });
    expect(prod.ios?.privacyManifests).toEqual({
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
      ],
    });
    expect(prod.updates).toEqual({
      enabled: false,
      checkAutomatically: 'NEVER',
      fallbackToCacheTimeout: 0,
    });
    expect(prod.extra).toEqual({
      appEnv: 'production',
      apiBaseUrl: 'https://x.test',
      appCheckDebugToken: null,
    });
  });

  test('production builds with EAS_PROJECT_ID enable EAS Update on the production channel', () => {
    const projectId = '11111111-2222-3333-4444-555555555555';
    const prod = createAppConfig(
      { APP_ENV: 'production', EAS_PROJECT_ID: projectId, IOS_BUILD_NUMBER: '42' },
      noFiles,
    );
    expect(prod.runtimeVersion).toEqual({ policy: 'fingerprint' });
    expect(prod.updates).toEqual({
      enabled: true,
      url: `https://u.expo.dev/${projectId}`,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 5000,
      requestHeaders: {
        'expo-channel-name': 'production',
      },
    });
    expect(prod.extra).toEqual({
      appEnv: 'production',
      apiBaseUrl: PROD_API_URL,
      appCheckDebugToken: null,
      eas: { projectId },
    });
  });
});
