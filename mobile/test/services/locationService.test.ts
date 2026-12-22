import { useCurrentPosition, useLocationStore } from '@/stores/locationStore';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { createElement, Fragment, type ReactNode } from 'react';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { locationAt } from '@/test/helpers/location';

function bindLocation({ children }: { children: ReactNode }) {
  return createElement(Fragment, null, createElement(LocationBinder), children);
}

const getPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const watchPosition = jest.mocked(Location.watchPositionAsync);

const LOOP = { lat: 41.8781, lng: -87.6298 };

function permissionResponse(status: string) {
  return { status } as Awaited<ReturnType<typeof Location.getForegroundPermissionsAsync>>;
}

beforeEach(() => {
  jest.clearAllMocks();
  useLocationStore.setState(useLocationStore.getInitialState());
});

test('does not watch and returns null without permission', async () => {
  getPermission.mockResolvedValue(permissionResponse('denied'));
  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });

  await waitFor(() => expect(getPermission).toHaveBeenCalled());
  expect(watchPosition).not.toHaveBeenCalled();
  expect(result.current).toBeNull();
});

test('watches at balanced accuracy every 25 m and returns the latest position', async () => {
  const remove = jest.fn();
  let report: Location.LocationCallback = () => undefined;
  getPermission.mockResolvedValue(permissionResponse('granted'));
  watchPosition.mockImplementation(async (_options, callback) => {
    report = callback;
    return { remove };
  });

  const { result, unmount } = await renderHook(() => useCurrentPosition(), {
    wrapper: bindLocation,
  });
  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1));
  expect(watchPosition.mock.calls[0]?.[0]).toEqual({
    accuracy: Location.Accuracy.Balanced,
    distanceInterval: 25,
  });

  await act(async () => {
    report(locationAt(LOOP));
  });
  expect(result.current).toEqual(LOOP);

  await unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('starts from the last known position', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(locationAt(LOOP));

  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });

  await waitFor(() => expect(result.current).toEqual(LOOP));
});

test('a stopped watch ignores late location callbacks', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  const binding = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });
  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1));
  const report = watchPosition.mock.calls[0]![1];
  await binding.unmount();
  const reader = await renderHook(() => useCurrentPosition());
  await act(async () => report(locationAt(LOOP)));
  expect(reader.result.current === null).toBe(true);
});

test('a cached watch reading must meet the same accuracy limit as the last known position', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });
  const report = watchPosition.mock.calls[0]![1];
  const fix = locationAt(LOOP);
  const coords = { ...fix.coords, accuracy: 500 };

  await act(async () => report({ ...fix, coords, timestamp: Date.now() - 5_000 }));
  expect(result.current === null).toBe(true);

  await act(async () => report({ ...fix, coords, timestamp: Date.now() }));
  expect(result.current).toEqual(LOOP);
});
