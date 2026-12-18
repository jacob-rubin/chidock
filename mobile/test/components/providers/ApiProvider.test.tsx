import { focusManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { ApiProvider } from '@/components/providers/ApiProvider';
import { useApi } from '@/hooks/useApi';
import { useSnapshotAge } from '@/hooks/useSnapshotAge';
import { StationMode } from '@/services/api/types';

jest.mock('@/config/runtimeConfig', () => ({
  getAppConfig: () => ({ apiBaseUrl: 'https://api.example.test' }),
}));
jest.mock('@/services/app-check/appCheck', () => ({ getAppCheckToken: async () => 'test' }));

afterEach(() => {
  jest.restoreAllMocks();
});

test('a station response updates snapshot age through the app provider', async () => {
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const snapshot = { fetchedAt: '2026-11-27T11:59:20Z', ageSeconds: 40, stale: false };
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ stations: [], snapshot }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );

  const { result } = await renderHook(() => ({ api: useApi(), age: useSnapshotAge() }), {
    wrapper: ApiProvider,
  });
  expect(result.current.age).toBeNull();
  await act(async () => {
    await result.current.api.nearbyStations({
      at: { lat: 41.88, lng: -87.63 },
      mode: StationMode.Pickup,
      min: 1,
      limit: 1,
    });
  });
  expect(result.current.age).toEqual({ ageSeconds: 40, stale: false });
});

test('forwards foreground changes to Query and removes its listener on unmount', async () => {
  const remove = jest.fn();
  let onChange: (state: AppStateStatus) => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    onChange = listener as typeof onChange;
    return { remove };
  });
  const focus = jest.spyOn(focusManager, 'setFocused').mockImplementation(() => undefined);

  const { unmount } = await renderHook(() => useApi(), { wrapper: ApiProvider });
  onChange('background');
  expect(focus).toHaveBeenLastCalledWith(false);
  onChange('active');
  expect(focus).toHaveBeenLastCalledWith(true);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});
