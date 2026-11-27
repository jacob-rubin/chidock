import Constants from 'expo-constants';

export enum AppEnv {
  Development = 'development',
  Production = 'production',
}

export interface AppConfig {
  appEnv: AppEnv;
  apiBaseUrl: string;
  appCheckDebugToken: string | null;
}

export function getAppConfig(): AppConfig {
  const extra = Constants.expoConfig?.extra ?? {};
  const appEnv = Object.values(AppEnv).find((value) => value === extra.appEnv);
  const apiBaseUrl: unknown = extra.apiBaseUrl;
  if (!appEnv || typeof apiBaseUrl !== 'string' || apiBaseUrl === '') {
    throw new Error('app.config.ts must set extra.appEnv and extra.apiBaseUrl');
  }

  // Expo inlines EXPO_PUBLIC_ variables only for this exact member access.
  const debugToken = process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN;
  return {
    appEnv,
    apiBaseUrl,
    appCheckDebugToken: appEnv === AppEnv.Development && debugToken ? debugToken : null,
  };
}
