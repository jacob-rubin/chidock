import { useLocationPermission, useLocationStore } from '@/stores/locationStore';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { createElement, Fragment, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { LocationPermission } from '@/types/locationPermission';

function bindLocation({ children }: { children: ReactNode }) {
  return createElement(Fragment, null, createElement(LocationBinder), children);
}

const getPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const requestPermission = jest.mocked(Location.requestForegroundPermissionsAsync);

function permissionResponse(status: string) {
  return { status } as Awaited<ReturnType<typeof Location.getForegroundPermissionsAsync>>;
}

beforeEach(() => {
  jest.clearAllMocks();
  useLocationStore.setState(useLocationStore.getInitialState());
});

test('losing permission forgets the position and when it was fixed', () => {
  useLocationStore.setState({
    status: LocationPermission.Granted,
    position: { lat: 1, lng: 2 },
    locatedAt: 9,
  });

  useLocationStore.getState().setPermission(LocationPermission.Denied);

  expect(useLocationStore.getState()).toMatchObject({ position: null, locatedAt: null });
});

test.each([
  ['granted', LocationPermission.Granted],
  ['denied', LocationPermission.Denied],
  ['undetermined', LocationPermission.Undetermined],
])('maps the "%s" status', async (status, expected) => {
  getPermission.mockResolvedValue(permissionResponse(status));
  const { result } = await renderHook(() => useLocationPermission(), { wrapper: bindLocation });

  await waitFor(() => expect(result.current).toBe(expected));
});

test('is null until the status has been read', async () => {
  getPermission.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderHook(() => useLocationPermission(), { wrapper: bindLocation });

  expect(result.current).toBeNull();
});

test('request asks iOS and shares the answer with every reader', async () => {
  getPermission.mockResolvedValue(permissionResponse('undetermined'));
  requestPermission.mockResolvedValue(permissionResponse('granted'));
  const first = await renderHook(() => useLocationPermission(), { wrapper: bindLocation });
  const second = await renderHook(() => useLocationPermission(), { wrapper: bindLocation });
  await waitFor(() => expect(first.result.current).toBe(LocationPermission.Undetermined));

  let answer: LocationPermission | undefined;
  await act(async () => {
    answer = await useLocationStore.getState().request();
  });

  expect(answer).toBe(LocationPermission.Granted);
  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(second.result.current).toBe(LocationPermission.Granted);
});

test('re-reads the status when the app returns to the foreground', async () => {
  const listeners: ((status: AppStateStatus) => void)[] = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener as (status: AppStateStatus) => void);
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  getPermission.mockResolvedValue(permissionResponse('denied'));
  const { result } = await renderHook(() => useLocationPermission(), { wrapper: bindLocation });
  await waitFor(() => expect(result.current).toBe(LocationPermission.Denied));

  getPermission.mockResolvedValue(permissionResponse('granted'));
  await act(async () => {
    listeners.forEach((listener) => listener('active'));
  });

  await waitFor(() => expect(result.current).toBe(LocationPermission.Granted));
  spy.mockRestore();
});
