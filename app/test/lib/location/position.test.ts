import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { createElement, Fragment, type ReactNode } from 'react';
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
    timestamp: 0,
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

test('starts from the last known position', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(locationAt(LOOP));

  const { result } = await renderHook(() => useCurrentPosition(), { wrapper: bindLocation });

  await waitFor(() => expect(result.current).toEqual(LOOP));
});
