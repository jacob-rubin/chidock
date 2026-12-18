import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AppEnv, getAppConfig } from '@/config/runtimeConfig';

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
});

test('reads the environment, API URL, and debug token in development', () => {
  mockExtra.current = {
    appEnv: 'development',
    apiBaseUrl: DEV_API_URL,
    appCheckDebugToken: 'debug-token',
  };

  expect(getAppConfig()).toEqual({
    appEnv: AppEnv.Development,
    apiBaseUrl: DEV_API_URL,
    appCheckDebugToken: 'debug-token',
  });
});

test('treats an empty or missing debug token as null', () => {
  mockExtra.current = {
    appEnv: 'development',
    apiBaseUrl: DEV_API_URL,
    appCheckDebugToken: '',
  };

  expect(getAppConfig().appCheckDebugToken).toBeNull();

  mockExtra.current = {
    appEnv: 'development',
    apiBaseUrl: DEV_API_URL,
    appCheckDebugToken: null,
  };

  expect(getAppConfig().appCheckDebugToken).toBeNull();
});

test('production never uses a debug token', () => {
  mockExtra.current = {
    appEnv: 'production',
    apiBaseUrl: 'https://api.example.test',
    appCheckDebugToken: 'debug-token',
  };

  expect(getAppConfig()).toEqual({
    appEnv: AppEnv.Production,
    apiBaseUrl: 'https://api.example.test',
    appCheckDebugToken: null,
  });
});

test('does not reference EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN in bundle code', () => {
  const source = readFileSync(path.resolve(__dirname, '../../src/config/runtimeConfig.ts'), 'utf8');
  expect(source).not.toContain('EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN');
});

test('fails when the build did not set extra', () => {
  mockExtra.current = { appEnv: 'development' };

  expect(() => getAppConfig()).toThrow('apiBaseUrl');
});
