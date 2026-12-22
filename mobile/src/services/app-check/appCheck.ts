import { getApp } from '@react-native-firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
  type AppCheck,
} from '@react-native-firebase/app-check';
import { AppCheckTokenError } from '@/services/api/errors';
import { AppEnv, type AppConfig } from '@/config/runtimeConfig';

export enum AppleAppCheckProvider {
  Debug = 'debug',
  AppAttest = 'appAttest',
}

let appCheck: Promise<AppCheck> | null = null;
let pendingToken: Promise<string> | null = null;

/** App Attest does not run in the simulator, so development builds use a registered debug token. */
export function appleProviderFor(appEnv: AppEnv): AppleAppCheckProvider {
  return appEnv === AppEnv.Production
    ? AppleAppCheckProvider.AppAttest
    : AppleAppCheckProvider.Debug;
}

export function initAppCheck(config: AppConfig): Promise<void> {
  appCheck ??= Promise.resolve().then(() => {
    const provider = new ReactNativeFirebaseAppCheckProvider();
    const appleProvider = appleProviderFor(config.appEnv);
    provider.configure({
      apple: config.appCheckDebugToken
        ? { provider: appleProvider, debugToken: config.appCheckDebugToken }
        : { provider: appleProvider },
    });
    return initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true });
  });
  return appCheck.then(() => undefined);
}

export async function getAppCheckToken(): Promise<string> {
  if (!appCheck) {
    throw new AppCheckTokenError();
  }
  pendingToken ??= appCheck
    .then((instance) => getToken(instance, false))
    .then(({ token }) => token)
    .finally(() => {
      pendingToken = null;
    });
  return pendingToken;
}
