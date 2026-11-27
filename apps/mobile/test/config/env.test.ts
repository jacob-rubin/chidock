import { AppEnv, getAppConfig } from '../../src/config/env';

const mockExtra: { current: Record<string, unknown> | undefined } = { current: undefined };

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra.current };
    },
  },
}));

const DEV_API_URL = 'https://chidock-api-3ywymqha3a-uc.a.run.app';

afterEach(() => {
  mockExtra.current = undefined;
  delete process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN;
});

test('reads the environment, API URL, and debug token in development', () => {
  mockExtra.current = { appEnv: 'development', apiBaseUrl: DEV_API_URL };
  process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN = 'debug-token';

  expect(getAppConfig()).toEqual({
    appEnv: AppEnv.Development,
    apiBaseUrl: DEV_API_URL,
    appCheckDebugToken: 'debug-token',
  });
});

test('treats an empty debug token as missing', () => {
  mockExtra.current = { appEnv: 'development', apiBaseUrl: DEV_API_URL };
  process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN = '';

  expect(getAppConfig().appCheckDebugToken).toBeNull();
});

test('production never uses a debug token', () => {
  mockExtra.current = { appEnv: 'production', apiBaseUrl: 'https://api.example.test' };
  process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN = 'debug-token';

  expect(getAppConfig()).toEqual({
    appEnv: AppEnv.Production,
    apiBaseUrl: 'https://api.example.test',
    appCheckDebugToken: null,
  });
});

test('fails when the build did not set extra', () => {
  mockExtra.current = { appEnv: 'development' };

  expect(() => getAppConfig()).toThrow('apiBaseUrl');
});
