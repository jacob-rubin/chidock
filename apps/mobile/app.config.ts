import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ExpoConfig } from 'expo/config';

type BuildEnv = Record<string, string | undefined>;

// Mirrors AppEnv in src/config/env.ts; kept separate because this file imports node built-ins and must stay out of the app bundle.
enum BuildAppEnv {
  Development = 'development',
  Production = 'production',
}

export interface AppExtra {
  appEnv: BuildAppEnv;
  apiBaseUrl: string;
}

const DEFAULT_API_BASE_URL: Record<BuildAppEnv, string | null> = {
  [BuildAppEnv.Development]: 'https://chidock-api-3ywymqha3a-uc.a.run.app',
  // FE-07 sets the prod URL.
  [BuildAppEnv.Production]: null,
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
  const apiBaseUrl = env.API_BASE_URL || DEFAULT_API_BASE_URL[appEnv];
  if (!apiBaseUrl) {
    throw new Error(`API_BASE_URL is required for ${appEnv} builds`);
  }
  return { appEnv, apiBaseUrl };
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

export function createAppConfig(
  env: BuildEnv,
  fileExists: (relativePath: string) => boolean,
): ExpoConfig {
  const extra = resolveExtra(env);
  const isDevelopment = extra.appEnv === BuildAppEnv.Development;

  return {
    name: 'ChiDock',
    slug: 'chidock',
    scheme: 'chidock',
    version: '0.1.0',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    backgroundColor: '#1C1F25',
    platforms: ['ios'],
    ios: {
      bundleIdentifier: 'com.jacobrubin.chidock',
      supportsTablet: false,
      googleServicesFile: resolveGoogleServicesFile(env, fileExists),
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        // Lets the simulator call a local API over http://localhost:8080.
        ...(isDevelopment ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : {}),
      },
    },
    plugins: [
      'expo-router',
      // React Native Firebase 27 links Firebase through Swift Package Manager, which needs dynamic frameworks.
      ['expo-build-properties', { ios: { deploymentTarget: '18.4', useFrameworks: 'dynamic' } }],
      '@react-native-firebase/app',
      '@react-native-firebase/app-check',
      // When In Use only: trip mode follows the rider only while the app is open (TD-28).
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            "ChiDock uses your location to find bikes near you and follow your trip. It's never stored or logged.",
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
    extra: { ...extra },
  };
}

export default createAppConfig(process.env, (relativePath) =>
  existsSync(path.join(__dirname, relativePath)),
);
