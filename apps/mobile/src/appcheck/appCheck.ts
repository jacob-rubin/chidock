import { getApp } from '@react-native-firebase/app';
import {
  getToken,
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
  type AppCheck,
} from '@react-native-firebase/app-check';
import { AppCheckTokenError } from '../api/errors';
import { AppEnv, type AppConfig } from '../config/env';

export enum AppleAppCheckProvider {
  Debug = 'debug',
  AppAttest = 'appAttest',
}

let appCheck: Promise<AppCheck> | null = null;

/** App Attest does not run in the simulator, so development builds use a registered debug token. */
export function appleProviderFor(appEnv: AppEnv): AppleAppCheckProvider {
  return appEnv === AppEnv.Production
    ? AppleAppCheckProvider.AppAttest
    : AppleAppCheckProvider.Debug;
}

function startAppCheck(config: AppConfig): Promise<AppCheck> {
  return Promise.resolve().then(() => {
    const provider = new ReactNativeFirebaseAppCheckProvider();
    const appleProvider = appleProviderFor(config.appEnv);
    provider.configure({
      apple: config.appCheckDebugToken
        ? { provider: appleProvider, debugToken: config.appCheckDebugToken }
        : { provider: appleProvider },
    });
    return initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true });
  });
}

export function initAppCheck(config: AppConfig): Promise<void> {
  if (!appCheck) {
    const pending = startAppCheck(config);
    appCheck = pending;
    void pending.catch(() => {
      if (appCheck === pending) appCheck = null;
    });
  }
  return appCheck.then(() => undefined);
}

export async function getAppCheckToken(): Promise<string> {
  if (!appCheck) {
    throw new AppCheckTokenError();
  }
  const { token } = await getToken(await appCheck, false);
  return token;
}
