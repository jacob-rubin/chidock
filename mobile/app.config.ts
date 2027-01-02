import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ExpoConfig } from 'expo/config';

type BuildEnv = Record<string, string | undefined>;

enum BuildAppEnv {
  Development = 'development',
  Production = 'production',
}

export interface AppExtra {
  appEnv: BuildAppEnv;
  apiBaseUrl: string;
  appCheckDebugToken: string | null;
}

const DEFAULT_API_BASE_URL: Record<BuildAppEnv, string> = {
  [BuildAppEnv.Development]: 'https://chidock-api-3ywymqha3a-uc.a.run.app',
  [BuildAppEnv.Production]: 'https://chidock-api-ir3vkikfoq-uc.a.run.app',
};

const GOOGLE_SERVICES_FILE: Record<BuildAppEnv, string> = {
  [BuildAppEnv.Development]: './firebase/dev/GoogleService-Info.plist',
  [BuildAppEnv.Production]: './firebase/prod/GoogleService-Info.plist',
};

const PLACEHOLDER_GOOGLE_SERVICES_FILE = './firebase/placeholder/GoogleService-Info.plist';

function resolveAppEnv(env: BuildEnv): BuildAppEnv {
  const value = env.APP_ENV ?? BuildAppEnv.Development;
  const appEnv = Object.values(BuildAppEnv).find((candidate) => candidate === value);
  if (!appEnv) {
    throw new Error('APP_ENV must be development or production');
  }
  return appEnv;
}

export function resolveExtra(env: BuildEnv): AppExtra {
  const appEnv = resolveAppEnv(env);
  const apiBaseUrl = env.API_BASE_URL ?? DEFAULT_API_BASE_URL[appEnv];
  if (!apiBaseUrl) {
    throw new Error(`API_BASE_URL is required for ${appEnv} builds`);
  }
  const appCheckDebugToken =
    appEnv === BuildAppEnv.Development && env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN
      ? env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN
      : null;
  return { appEnv, apiBaseUrl, appCheckDebugToken };
}

export function resolveGoogleServicesFile(
  env: BuildEnv,
  fileExists: (relativePath: string) => boolean,
): string {
  if (env.GOOGLE_SERVICE_INFO_PLIST) {
    return env.GOOGLE_SERVICE_INFO_PLIST;
  }
  const envFile = GOOGLE_SERVICES_FILE[resolveAppEnv(env)];
  return fileExists(envFile) ? envFile : PLACEHOLDER_GOOGLE_SERVICES_FILE;
}

const EAS_UPDATE_CHANNEL = 'production';
const OTA_LAUNCH_WAIT_MS = 5000;

function resolveEasProjectId(appEnv: BuildAppEnv, env: BuildEnv): string | null {
  if (appEnv !== BuildAppEnv.Production) {
    return null;
  }
  const projectId = env.EAS_PROJECT_ID?.trim();
  return projectId ? projectId : null;
}

function resolveUpdatesConfig(easProjectId: string | null): NonNullable<ExpoConfig['updates']> {
  if (!easProjectId) {
    return {
      enabled: false,
      checkAutomatically: 'NEVER',
      fallbackToCacheTimeout: 0,
    };
  }
  return {
    enabled: true,
    url: `https://u.expo.dev/${easProjectId}`,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: OTA_LAUNCH_WAIT_MS,
    requestHeaders: {
      'expo-channel-name': EAS_UPDATE_CHANNEL,
    },
  };
}

export function createAppConfig(
  env: BuildEnv,
  fileExists: (relativePath: string) => boolean,
): ExpoConfig {
  const extra = resolveExtra(env);
  const isDevelopment = extra.appEnv === BuildAppEnv.Development;
  const buildNumber = env.IOS_BUILD_NUMBER || '1';
  const easProjectId = resolveEasProjectId(extra.appEnv, env);

  return {
    name: 'ChiDock',
    slug: 'chidock',
    scheme: 'chidock',
    version: `1.0.${buildNumber}`,
    runtimeVersion: { policy: 'fingerprint' },
    icon: './assets/icon.png',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    backgroundColor: '#1C1F25',
    platforms: ['ios'],
    updates: resolveUpdatesConfig(easProjectId),
    ios: {
      bundleIdentifier: 'com.jacobrubin.chidock',
      buildNumber,
      supportsTablet: false,
      googleServicesFile: resolveGoogleServicesFile(env, fileExists),
      entitlements: {
        'com.apple.developer.devicecheck.appattest-environment': isDevelopment
          ? 'development'
          : 'production',
      },
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        NSPrivacyCollectedDataTypes: [],
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
            NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
          },
        ],
      },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        // Turning this on would make the App Store's "Data Not Collected" answer false.
        FirebaseDataCollectionDefaultEnabled: false,
        // Lets the simulator call a local API over http://localhost:8080.
        ...(isDevelopment ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : {}),
      },
    },
    plugins: [
      'expo-router',
      'expo-status-bar',
      [
        'expo-splash-screen',
        { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#1C1F25' },
      ],
      ['expo-build-properties', { ios: { deploymentTarget: '26.0', useFrameworks: 'dynamic' } }],
      '@react-native-firebase/app',
      '@react-native-firebase/app-check',
      // When In Use only: trip mode follows the rider only while the app is open (TD-28).
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            "ChiDock uses your location to find bikes and docks, plan routes and follow your trip while the app is open. It is sent to ChiDock's server and Apple Maps.",
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          motionUsagePermission: false,
          isIosBackgroundLocationEnabled: false,
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      ...extra,
      ...(easProjectId ? { eas: { projectId: easProjectId } } : {}),
    },
  };
}

export default createAppConfig(process.env, (relativePath) =>
  existsSync(path.join(__dirname, relativePath)),
);
