import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { createElement, Fragment, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { LocationBinder } from '../../src/location/LocationBinder';
import { resetLocationPermission } from '../../src/location/permission';
import { resetCurrentPosition, useCurrentPosition } from '../../src/location/position';

function bindLocation({ children }: { children: ReactNode }) {
  return createElement(Fragment, null, createElement(LocationBinder), children);
}

const getPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const watchPosition = jest.mocked(Location.watchPositionAsync);

const LOOP = { lat: 41.8781, lng: -87.6298 };

function permissionResponse(status: string) {
  return { status } as Awaited<ReturnType<typeof Location.getForegroundPermissionsAsync>>;
}

function locationAt({ lat, lng }: { lat: number; lng: number }): Location.LocationObject {
  return {
    coords: {
      latitude: lat,
      longitude: lng,
      altitude: null,
      accuracy: 10,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: Date.now(),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  resetLocationPermission();
  resetCurrentPosition();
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

test('starts from a fresh, accurate last known position', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(locationAt(LOOP));

  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });

  await waitFor(() => expect(result.current).toEqual(LOOP));
  expect(Location.getLastKnownPositionAsync).toHaveBeenCalledWith({
    maxAge: 120_000,
    requiredAccuracy: 100,
  });
});

test('ignores a stale cached fix', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  watchPosition.mockResolvedValue({ remove: jest.fn() });
  const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);
  lastKnown.mockResolvedValue({
    ...locationAt({ lat: 41.8, lng: -87.7 }),
    timestamp: Date.now() - 120_000 - 1,
  });

  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });
  await waitFor(() => expect(lastKnown).toHaveBeenCalled());
  expect(result.current).toBeNull();
});

test('ignores a fix that is too inaccurate', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  watchPosition.mockResolvedValue({ remove: jest.fn() });
  const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);
  lastKnown.mockResolvedValue({
    ...locationAt(LOOP),
    coords: { ...locationAt(LOOP).coords, accuracy: 101 },
  });

  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });
  await waitFor(() => expect(lastKnown).toHaveBeenCalled());
  expect(result.current).toBeNull();
});

test('drops a fix in the background and ignores a stale cache after travel', async () => {
  const previous = AppState.currentState;
  const listeners: Array<(status: AppStateStatus) => void> = [];
  jest.mocked(AppState.addEventListener).mockImplementation((_type, listener) => {
    listeners.push(listener as (status: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  getPermission.mockResolvedValue(permissionResponse('granted'));
  const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);
  lastKnown.mockResolvedValue(locationAt(LOOP));
  let report: Location.LocationCallback = () => undefined;
  watchPosition.mockImplementation(async (_options, callback) => {
    report = callback;
    return { remove: jest.fn() };
  });

  try {
    const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });
    await waitFor(() => expect(result.current).toEqual(LOOP));

    AppState.currentState = 'background';
    await act(async () => {
      listeners.forEach((listener) => listener('background'));
    });
    await waitFor(() => expect(result.current).toBeNull());

    lastKnown.mockResolvedValue({
      ...locationAt({ lat: 41.8, lng: -87.7 }),
      timestamp: Date.now() - 30 * 60 * 1000,
    });
    AppState.currentState = 'active';
    await act(async () => {
      listeners.forEach((listener) => listener('active'));
    });
    await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(lastKnown).toHaveBeenCalledTimes(2));
    expect(result.current).toBeNull();

    const arrived = { lat: 41.9, lng: -87.65 };
    await act(async () => {
      report(locationAt(arrived));
    });
    expect(result.current).toEqual(arrived);
  } finally {
    AppState.currentState = previous;
    jest.mocked(AppState.addEventListener).mockImplementation(() => ({ remove: jest.fn() }));
  }
});
