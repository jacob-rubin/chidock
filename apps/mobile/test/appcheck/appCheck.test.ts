import { AppEnv, type AppConfig } from '../../src/config/env';

const mockApp = { name: '[DEFAULT]' };
const mockInstance = { app: mockApp };
const mockConfigure = jest.fn();
const mockInitializeAppCheck = jest.fn(async (..._args: unknown[]) => mockInstance);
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

type AppCheckModule = typeof import('../../src/appcheck/appCheck');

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
    appCheck = jest.requireActual<AppCheckModule>('../../src/appcheck/appCheck');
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

test('retries initialization after a failure', async () => {
  mockInitializeAppCheck.mockRejectedValueOnce(new Error('network'));

  await expect(appCheck.initAppCheck(DEV)).rejects.toThrow('network');
  await expect(appCheck.initAppCheck(DEV)).resolves.toBeUndefined();

  expect(mockInitializeAppCheck).toHaveBeenCalledTimes(2);
});

test('getAppCheckToken fails before initialization', async () => {
  await expect(appCheck.getAppCheckToken()).rejects.toThrow('App Check token');
  expect(mockGetToken).not.toHaveBeenCalled();
});
