import { AppEnv, type AppConfig } from '@/config/runtimeConfig';

const mockApp = { name: '[DEFAULT]' };
const mockInstance = { app: mockApp };
const mockConfigure = jest.fn();
const mockInitializeAppCheck = jest.fn((..._args: unknown[]) => mockInstance);
const mockGetToken = jest.fn(async (..._args: unknown[]) => ({
  token: 'app-check-token',
  expireTimeMillis: 0,
}));

jest.mock('@react-native-firebase/app', () => ({ getApp: () => mockApp }));
jest.mock('@react-native-firebase/app-check', () => ({
  ReactNativeFirebaseAppCheckProvider: jest.fn(() => ({ configure: mockConfigure })),
  initializeAppCheck: (...args: unknown[]) => mockInitializeAppCheck(...args),
  getToken: (...args: unknown[]) => mockGetToken(...args),
}));

type AppCheckModule = typeof import('@/services/app-check/appCheck');

const DEV: AppConfig = {
  appEnv: AppEnv.Development,
  apiBaseUrl: 'https://api.example.test',
  appCheckDebugToken: 'debug-token',
};
const PROD: AppConfig = {
  appEnv: AppEnv.Production,
  apiBaseUrl: 'https://api.example.test',
  appCheckDebugToken: null,
};

let appCheck: AppCheckModule;

beforeEach(() => {
  jest.clearAllMocks();
  jest.isolateModules(() => {
    appCheck = jest.requireActual<AppCheckModule>('@/services/app-check/appCheck');
  });
});

test('development uses the debug provider and release builds use App Attest only', () => {
  expect(appCheck.appleProviderFor(AppEnv.Development)).toBe('debug');
  expect(appCheck.appleProviderFor(AppEnv.Production)).toBe('appAttest');
});

test('initAppCheck configures the debug provider with the token and auto-refresh', async () => {
  await appCheck.initAppCheck(DEV);

  expect(mockConfigure).toHaveBeenCalledWith({
    apple: { provider: 'debug', debugToken: 'debug-token' },
  });
  const provider = jest.mocked(mockConfigure).mock.contexts[0];
  expect(mockInitializeAppCheck).toHaveBeenCalledWith(mockApp, {
    provider,
    isTokenAutoRefreshEnabled: true,
  });
});

test('initAppCheck configures App Attest without a debug token in production', async () => {
  await appCheck.initAppCheck(PROD);

  expect(mockConfigure).toHaveBeenCalledTimes(1);
  expect(mockConfigure.mock.calls[0]?.[0]).toStrictEqual({ apple: { provider: 'appAttest' } });
});

test('initAppCheck initializes once', async () => {
  await appCheck.initAppCheck(DEV);
  await appCheck.initAppCheck(DEV);

  expect(mockInitializeAppCheck).toHaveBeenCalledTimes(1);
});

test('getAppCheckToken returns the cached token string', async () => {
  await appCheck.initAppCheck(DEV);

  await expect(appCheck.getAppCheckToken()).resolves.toBe('app-check-token');
  expect(mockGetToken).toHaveBeenCalledWith(mockInstance, false);
});

test('getAppCheckToken fails before initialization', async () => {
  await expect(appCheck.getAppCheckToken()).rejects.toThrow('App Check token');
  expect(mockGetToken).not.toHaveBeenCalled();
});

test('warmup and nearby share one token request and release it on settlement', async () => {
  await appCheck.initAppCheck(PROD);
  await Promise.all([appCheck.getAppCheckToken(), appCheck.getAppCheckToken()]);
  expect(mockGetToken).toHaveBeenCalledTimes(1);
  await appCheck.getAppCheckToken();
  expect(mockGetToken).toHaveBeenCalledTimes(2);
});

test('a failed warmup does not prevent a later token request', async () => {
  await appCheck.initAppCheck(PROD);
  mockGetToken.mockRejectedValueOnce(new Error('offline'));

  await expect(appCheck.getAppCheckToken()).rejects.toThrow('offline');
  await expect(appCheck.getAppCheckToken()).resolves.toBe('app-check-token');
  expect(mockGetToken).toHaveBeenCalledTimes(2);
});
