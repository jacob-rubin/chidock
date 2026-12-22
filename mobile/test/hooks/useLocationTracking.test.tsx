import {
  useCurrentPosition,
  useLocationPermission,
  useLocationStore,
} from '@/stores/locationStore';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, Text, type AppStateStatus } from 'react-native';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { locationAt } from '@/test/helpers/location';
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
  const now = Date.now();
  let report: Location.LocationCallback = () => undefined;
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(locationAt(LOOP, now - 4_000));
  watchPosition.mockImplementation(async (_options, callback) => {
    report = callback;
    return { remove: jest.fn() };
  });

  await render(<LocationBinder />);
  await waitFor(() => expect(useLocationStore.getState().locatedAt).toBe(now - 4_000));

  expect(useLocationStore.getState().isCached).toBe(true);
  const live = locationAt(LOOP);
  await act(async () => report(live));

  expect(useLocationStore.getState()).toMatchObject({
    position: LOOP,
    locatedAt: live.timestamp,
    isCached: false,
  });
});

test('starts the watch immediately and reads the cache only once even if it hangs', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  const cached = jest.mocked(Location.getLastKnownPositionAsync);
  cached.mockReturnValueOnce(new Promise(() => {}));
  await render(<LocationBinder />);
  expect(watchPosition).toHaveBeenCalledTimes(1);
  expect(useLocationStore.getState().status).toBe('granted');
  expect(cached).toHaveBeenCalledTimes(1);
  expect(cached).toHaveBeenCalledWith({ maxAge: 60_000, requiredAccuracy: 200 });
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

test('an active trip keeps its last fix for the station recheck on return', async () => {
  getPermission.mockResolvedValue(permissionResponse('granted'));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  useTripStore.getState().begin(activeTrip());
  await render(<LocationBinder />);
  const change = jest.mocked(AppState.addEventListener).mock.calls[0]![1];
  const locatedAt = Date.now();
  await act(async () => useLocationStore.setState({ position: LOOP, locatedAt }));

  await act(async () => change('background'));
  await act(async () => change('active'));

  expect(useLocationStore.getState().locatedAt).toBe(locatedAt);
  expect(useLocationStore.getState().position).toBe(LOOP);
});

test.each(['cached', 'live'])(
  'a live reading wins over a cached one from the same moment when the %s one arrives first',
  async (first) => {
    const reading = locationAt(LOOP, Date.now() + 1_000);
    let resolveCached!: (reading: Location.LocationObject) => void;
    getPermission.mockResolvedValue(permissionResponse('granted'));
    jest.mocked(Location.getLastKnownPositionAsync).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCached = resolve;
      }),
    );
    await render(<LocationBinder />);
    const reportLive = watchPosition.mock.calls[0]![1];

    const arrivals = first === 'cached' ? [resolveCached, reportLive] : [reportLive, resolveCached];
    for (const arrive of arrivals) await act(async () => arrive(reading));

    expect(useLocationStore.getState()).toMatchObject({ position: LOOP, isCached: false });
  },
);
