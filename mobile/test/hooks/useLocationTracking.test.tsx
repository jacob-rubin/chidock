import { useLocationStore } from '@/stores/locationStore';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, Text, type AppStateStatus } from 'react-native';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { useLocationPermission } from '@/stores/locationStore';
import { useCurrentPosition } from '@/stores/locationStore';
import { useTripStore } from '@/stores/tripStore';
import { activeTrip } from '@/test/fixtures/activeTrip';
import { LOOP } from '@/test/fixtures/trip';

const getPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const watchPosition = jest.mocked(Location.watchPositionAsync);

function permissionResponse(status: string) {
  return { status } as Awaited<ReturnType<typeof Location.getForegroundPermissionsAsync>>;
}

function PermissionReaders() {
  return (
    <>
      <LocationBinder />
      <PermissionLabel />
      <PermissionLabel />
    </>
  );
}

function PermissionLabel() {
  const status = useLocationPermission();
  return <Text>{status ?? 'pending'}</Text>;
}

function PositionReaders({ count }: { count: number }) {
  return (
    <>
      <LocationBinder />
      {Array.from({ length: count }, (_, index) => (
        <PositionLabel key={index} />
      ))}
    </>
  );
}

function PositionLabel() {
  useCurrentPosition();
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  // A test below replaces this. Unmount calls remove(), so the stub has to return a subscription.
  jest.mocked(AppState.addEventListener).mockImplementation(() => ({ remove: jest.fn() }));
  useLocationStore.setState(useLocationStore.getInitialState());
  useTripStore.getState().clear();
});

test('follows the rider at navigation accuracy while a trip is active, then goes back', async () => {
  const remove = jest.fn();
  getPermission.mockResolvedValue(permissionResponse('granted'));
  watchPosition.mockResolvedValue({ remove });
  useTripStore.getState().begin(activeTrip());

  await render(<LocationBinder />);
  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1));
  expect(watchPosition.mock.calls[0]?.[0]).toEqual({
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 5,
  });

  await act(async () => useTripStore.getState().clear());

  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(2));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(watchPosition.mock.calls[1]?.[0]).toEqual({
    accuracy: Location.Accuracy.Balanced,
    distanceInterval: 25,
  });
});

test('records when each position was fixed, including the cached one', async () => {
  const fix = (timestamp: number) =>
    ({
      coords: { latitude: LOOP.lat, longitude: LOOP.lng, accuracy: 5 },
      timestamp,
    }) as Location.LocationObject;
  let report: Location.LocationCallback = () => undefined;
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fix(1_000));
  watchPosition.mockImplementation(async (_options, callback) => {
    report = callback;
    return { remove: jest.fn() };
  });

  await render(<LocationBinder />);
  await waitFor(() => expect(useLocationStore.getState().fixedAt).toBe(1_000));

  await act(async () => report(fix(5_000)));

  expect(useLocationStore.getState()).toMatchObject({ position: LOOP, fixedAt: 5_000 });
});

test('publishes permission without a cached fix once 250 ms pass', async () => {
  jest.useFakeTimers();
  try {
    getPermission.mockResolvedValue(permissionResponse('granted'));
    jest.mocked(Location.getLastKnownPositionAsync).mockReturnValueOnce(new Promise(() => {}));
    await render(<LocationBinder />);

    await act(async () => jest.advanceTimersByTimeAsync(249));
    expect(useLocationStore.getState().status).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(useLocationStore.getState().status).toBe('granted');
  } finally {
    jest.useRealTimers();
  }
});

test('one binder reads permission once and every reader sees a foreground change', async () => {
  const listeners: ((status: AppStateStatus) => void)[] = [];
  jest.mocked(AppState.addEventListener).mockImplementation((_type, listener) => {
    listeners.push(listener as (status: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  getPermission.mockResolvedValue(permissionResponse('granted'));

  await render(<PermissionReaders />);

  await waitFor(() => expect(screen.getAllByText('granted')).toHaveLength(2));
  expect(getPermission).toHaveBeenCalledTimes(1);

  getPermission.mockResolvedValue(permissionResponse('denied'));
  await act(async () => {
    listeners.forEach((listener) => listener('active'));
  });

  await waitFor(() => expect(screen.getAllByText('denied')).toHaveLength(2));
  expect(getPermission).toHaveBeenCalledTimes(2);
});

test('one binder watches position once, and a reader unmounting leaves the watch running', async () => {
  const remove = jest.fn();
  getPermission.mockResolvedValue(permissionResponse('granted'));
  watchPosition.mockResolvedValue({ remove });

  const { rerender, unmount } = await render(<PositionReaders count={1} />);
  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1));

  await rerender(<PositionReaders count={2} />);
  expect(watchPosition).toHaveBeenCalledTimes(1);

  await rerender(<PositionReaders count={1} />);
  expect(remove).not.toHaveBeenCalled();

  await unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('background stops the watch and returning waits for permission before restarting', async () => {
  const listeners: ((status: AppStateStatus) => void)[] = [];
  jest.mocked(AppState.addEventListener).mockImplementation((_type, listener) => {
    listeners.push(listener as (status: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  const remove = jest.fn();
  watchPosition.mockResolvedValue({ remove });
  getPermission.mockResolvedValue(permissionResponse('granted'));
  await render(<PositionReaders count={1} />);
  await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1));

  await act(async () => listeners.forEach((listener) => listener('background')));
  expect(remove).toHaveBeenCalledTimes(1);
  getPermission.mockResolvedValue(permissionResponse('denied'));
  await act(async () => listeners.forEach((listener) => listener('active')));
  expect(watchPosition).toHaveBeenCalledTimes(1);
  getPermission.mockResolvedValue(permissionResponse('granted'));
  await act(async () => listeners.forEach((listener) => listener('active')));
  expect(watchPosition).toHaveBeenCalledTimes(2);
});
