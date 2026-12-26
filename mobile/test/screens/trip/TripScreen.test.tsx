import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LatLng } from '@chidock/shared/mobile';
import { StationMode } from '@chidock/shared/mobile';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, AppState, Linking, type AlertButton, type AppStateStatus } from 'react-native';
import { api } from '@/services/api/client';
import type { Station, Trip, TripLeg } from '@/services/api/types';
import { ACTIVE_TRIP_KEY } from '@/services/storage/activeTripStorage';
import { TripScreen } from '@/screens/trip/TripScreen';
import { useJourney } from '@/stores/journeyStore';
import { useLocationStore } from '@/stores/locationStore';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { useTripStore } from '@/stores/tripStore';
import { LocationPermission } from '@/types/locationPermission';
import { CameraKind, RouteState } from '@/types/mapTypes';
import { TripPhase } from '@/types/trip/tripTypes';
import { activeTrip } from '@/test/fixtures/activeTrip';
import {
  DROPOFF_AT,
  dropoffStation,
  fromMyLocation,
  LOOP,
  NAVY_PIER,
  okTrip,
  PICKUP_AT,
  pickupStation,
  SNAPSHOT,
} from '@/test/fixtures/trip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const METERS_PER_DEGREE = 111_195;
const FRANKLIN = dropoffStation({
  id: 'dropoff-2',
  name: 'Franklin St & Illinois St',
  docks: 4,
  lat: 41.8907,
  lng: -87.6355,
  meetsThreshold: true,
});

let appStateListeners: ((status: AppStateStatus) => void)[] = [];

function north(at: LatLng, meters: number): LatLng {
  return { lat: at.lat + meters / METERS_PER_DEGREE, lng: at.lng };
}

function leg(kind: TripLeg['kind'], from: LatLng, to: LatLng, durationSeconds: number): TripLeg {
  return {
    kind,
    from,
    to,
    distanceMeters: 500,
    durationSeconds,
    polyline: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    steps: [],
  };
}

function plan(trip: Trip = okTrip()) {
  useJourney.getState().setRequest(fromMyLocation());
  useJourney.getState().selectTrip({ trip, minBikes: 2, minDocks: 2, plannedAt: new Date() });
}

/** North on Clark St, then west on Monroe St to the pickup. */
function tripWithSteps(): Trip {
  const corner = { lat: PICKUP_AT.lat, lng: LOOP.lng };
  const base = okTrip();
  const walk: TripLeg = {
    ...base.legs[0]!,
    polyline: [
      [LOOP.lat, LOOP.lng],
      [corner.lat, corner.lng],
      [PICKUP_AT.lat, PICKUP_AT.lng],
    ],
    steps: [
      { instruction: '', distanceMeters: 0, pathIndex: 0 },
      { instruction: 'Head north on Clark St', distanceMeters: 290, pathIndex: 0 },
      { instruction: 'Turn left onto Monroe St', distanceMeters: 940, pathIndex: 1 },
      { instruction: 'The destination is on your left', distanceMeters: 0, pathIndex: 2 },
    ],
  };
  return { ...base, legs: [walk, base.legs[1]!, base.legs[2]!] };
}

function answer(station: Station) {
  return { station, snapshot: SNAPSHOT };
}

function dropoffFillsUp(extraWalkSeconds: number) {
  jest
    .spyOn(api, 'station')
    .mockImplementation(async (id) =>
      answer(
        id === 'pickup-1'
          ? pickupStation({ meetsThreshold: true })
          : dropoffStation({ id, docks: 0, meetsThreshold: false }),
      ),
    );
  jest.spyOn(api, 'nearbyStations').mockResolvedValue({ stations: [FRANKLIN], snapshot: SNAPSHOT });
  jest
    .spyOn(api, 'directions')
    .mockImplementation(async ({ from, to, mode }) =>
      leg(mode, from, to, mode === 'walk' ? 120 + extraWalkSeconds : 500),
    );
}

async function moveTo(position: LatLng, ageMs = 0) {
  await act(async () => {
    useLocationStore.setState({
      status: LocationPermission.Granted,
      position,
      locatedAt: Date.now() - ageMs,
    });
  });
}

async function returnToApp() {
  await act(async () => appStateListeners.forEach((listener) => listener('background')));
  await act(async () => appStateListeners.forEach((listener) => listener('active')));
}

async function startRiding() {
  plan();
  await render(<TripScreen />);
  await moveTo(PICKUP_AT);
  await moveTo(north(PICKUP_AT, 100));
}

beforeEach(async () => {
  jest.clearAllMocks();
  appStateListeners = [];
  jest.mocked(AppState.addEventListener).mockImplementation((_type, listener) => {
    appStateListeners.push(listener as (status: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest
    .spyOn(api, 'station')
    .mockImplementation(async (id) =>
      answer(
        id === 'pickup-1'
          ? pickupStation({ meetsThreshold: true })
          : dropoffStation({ meetsThreshold: true }),
      ),
    );
  jest.spyOn(api, 'nearbyStations').mockResolvedValue({ stations: [], snapshot: SNAPSHOT });
  useTripStore.getState().clear();
  useJourney.getState().clear();
  useLocationStore.setState(useLocationStore.getInitialState());
  useMapScene.setState(EMPTY_SCENE);
  await AsyncStorage.clear();
  await moveTo(LOOP);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('"Start trip" opens the first walk, rechecks the pickup, and saves the trip', async () => {
  plan();
  await render(<TripScreen />);

  expect(screen.getByText('LEG 1 OF 3 · WALK TO PICKUP')).toBeOnTheScreen();
  expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Unlock in Divvy' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Navigate' })).toBeOnTheScreen();
  await waitFor(() =>
    expect(screen.getByText('8 bikes · re-checked just now · 3 min away')).toBeOnTheScreen(),
  );
  expect(api.station).toHaveBeenCalledWith('pickup-1', { mode: StationMode.Pickup, min: 2 });
  await waitFor(async () =>
    expect(JSON.parse((await AsyncStorage.getItem(ACTIVE_TRIP_KEY)) ?? 'null')).toMatchObject({
      phase: TripPhase.WalkToPickup,
    }),
  );
});

test('without a planned trip it returns home', async () => {
  await render(<TripScreen />);

  expect(mockRedirect).toHaveBeenCalledWith('/');
});

test('shows the next turn and the steps around it', async () => {
  plan(tripWithSteps());
  await render(<TripScreen />);

  // The banner counts down to the turn; the step row shows the step's length.
  expect(screen.getAllByText('0.2 mi')).toHaveLength(2);
  expect(screen.getAllByText('Head north on Clark St')).toHaveLength(2);
  expect(screen.getByText('Turn left onto Monroe St')).toBeOnTheScreen();
  expect(screen.getByText('Station is on your left')).toBeOnTheScreen();

  await moveTo({ lat: PICKUP_AT.lat, lng: LOOP.lng });

  expect(screen.getAllByText('Turn left onto Monroe St')).toHaveLength(2);
  expect(screen.getAllByText('Head north on Clark St')).toHaveLength(1);
});

test('reaching the pickup starts the ride and keeps the unlock shortcut until the rider leaves', async () => {
  plan();
  await render(<TripScreen />);

  await moveTo(north(PICKUP_AT, 20));

  expect(screen.getByText('LEG 2 OF 3 · RIDE TO DROPOFF')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Unlock in Divvy' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Navigate' })).toBeOnTheScreen();
  await waitFor(() =>
    expect(api.station).toHaveBeenCalledWith('dropoff-1', { mode: StationMode.Dropoff, min: 2 }),
  );

  await moveTo(north(PICKUP_AT, 100));

  expect(screen.queryByRole('button', { name: 'Unlock in Divvy' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Navigate by bike' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Save trip' })).toBeOnTheScreen();
});

test('a cached position does not move the trip forward', async () => {
  plan();
  await render(<TripScreen />);

  await moveTo(PICKUP_AT, 60_000);

  expect(screen.getByText('LEG 1 OF 3 · WALK TO PICKUP')).toBeOnTheScreen();
});

async function confirmUnlock() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await returnToApp();
  const buttons = alert.mock.calls.at(-1)?.[2];
  expect(buttons?.map(({ text }) => text)).toEqual(['Cancel', 'Start Ride']);
  await act(async () => buttons?.[1]?.onPress?.());
}

test('cancelling at pickup keeps the trip active and allows a retry', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  plan();
  await render(<TripScreen />);
  await fireEvent.press(screen.getByRole('button', { name: /Unlock/ }));
  await returnToApp();
  expect(alert).toHaveBeenCalledTimes(1);
  const buttons = alert.mock.calls[0]?.[2];
  expect(buttons?.[0]).toMatchObject({ text: 'Cancel', style: 'cancel' });
  await act(async () => buttons?.[0]?.onPress?.());
  await moveTo(PICKUP_AT);
  await returnToApp();
  expect(alert).toHaveBeenCalledTimes(1);
  expect(useTripStore.getState().trip?.phase).toBe(TripPhase.WalkToPickup);
  expect(screen.queryByText("Welcome back — you're riding")).toBeNull();
  expect(screen.getByRole('button', { name: 'End trip' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /Unlock/ }));
  await confirmUnlock();
  expect(useTripStore.getState().trip?.phase).toBe(TripPhase.Ride);
});

test('a retry during Ride asks once and Cancel keeps the riding leg', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await startRiding();
  await moveTo(PICKUP_AT);
  await fireEvent.press(screen.getByRole('button', { name: /Unlock/ }));
  await returnToApp();
  await returnToApp();
  expect(alert).toHaveBeenCalledTimes(1);
  const buttons = alert.mock.calls[0]?.[2];
  expect(buttons?.[1]?.text).toBe('Continue Ride');
  await act(async () => buttons?.[0]?.onPress?.());
  expect(useTripStore.getState().trip?.phase).toBe(TripPhase.Ride);
  expect(screen.getByRole('button', { name: /Unlock/ })).toBeOnTheScreen();
  expect(screen.queryByText("Welcome back — you're riding")).toBeNull();
});

test('confirming the unlock starts the ride, confirms the dock, and keeps the unlock button', async () => {
  plan();
  await render(<TripScreen />);
  await moveTo(north(PICKUP_AT, 45));

  await fireEvent.press(screen.getByRole('button', { name: 'Unlock in Divvy' }));
  expect(Linking.openURL).toHaveBeenCalledWith('https://chi.lft.to/lastmile_qr_scan');

  await confirmUnlock();

  await waitFor(() => expect(screen.getByText("Welcome back — you're riding")).toBeOnTheScreen());
  expect(
    screen.getByText(
      'Your dock is still free: Wells St & Hubbard St has 6 open docks, checked just now.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('LEG 2 OF 3 · RIDE TO DROPOFF')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
  expect(screen.queryByText("Welcome back — you're riding")).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Unlock in Divvy' }));
  expect(Linking.openURL).toHaveBeenCalledTimes(2);
  expect(Linking.openURL).toHaveBeenLastCalledWith('https://chi.lft.to/lastmile_qr_scan');
});

test('Navigate opens Apple Maps walking to the pickup, then cycling to the dropoff', async () => {
  plan();
  await render(<TripScreen />);

  await fireEvent.press(screen.getByRole('button', { name: 'Navigate' }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(
    'https://maps.apple.com/directions?destination=41.880700%2C-87.641100&mode=walking',
  );

  await moveTo(PICKUP_AT);
  await moveTo(north(PICKUP_AT, 100));
  await fireEvent.press(screen.getByRole('button', { name: 'Navigate by bike' }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(
    'https://maps.apple.com/directions?destination=41.889900%2C-87.634300&mode=cycling',
  );
});

test('a full dropoff with a nearby dock is swapped in and the route redrawn', async () => {
  dropoffFillsUp(70);
  await startRiding();

  await waitFor(() => expect(screen.getByText('Dropoff changed')).toBeOnTheScreen());
  expect(
    screen.getByText(
      'Wells St & Hubbard St filled up. New dropoff: Franklin St & Illinois St, 4 open docks, about 1 min more walking.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('LEG 2 OF 3 · RIDE TO NEW DROPOFF')).toBeOnTheScreen();
  expect(screen.getByText('Franklin St & Illinois St')).toBeOnTheScreen();
  expect(useMapScene.getState().routes[1]?.points.at(-1)).toEqual({
    lat: FRANKLIN.lat,
    lng: FRANKLIN.lng,
  });
});

test('a longer detour waits for the rider; keeping the dock leaves a warning with Recheck', async () => {
  dropoffFillsUp(400);
  await startRiding();

  await waitFor(() => expect(screen.getByText('Switch dropoff?')).toBeOnTheScreen());
  expect(screen.getByText('Wells St & Hubbard St')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Keep this dock' }));

  expect(screen.getByText('No open docks at your dropoff')).toBeOnTheScreen();
  const checks = jest.mocked(api.station).mock.calls.length;
  await fireEvent.press(screen.getByRole('button', { name: 'Recheck' }));

  await waitFor(() => expect(screen.getByText('Switch dropoff?')).toBeOnTheScreen());
  expect(jest.mocked(api.station).mock.calls.length).toBe(checks + 1);

  await fireEvent.press(screen.getByRole('button', { name: 'Switch' }));
  expect(screen.getByText('Dropoff changed')).toBeOnTheScreen();
  expect(screen.getByText('Franklin St & Illinois St')).toBeOnTheScreen();
});

test('a failed check keeps the route and says so', async () => {
  plan();
  jest.spyOn(api, 'station').mockRejectedValue(new TypeError('Network request failed'));
  await render(<TripScreen />);

  await waitFor(() => expect(screen.getByText("Couldn't recheck your pickup")).toBeOnTheScreen());
  expect(screen.getByText("8 bikes · couldn't recheck · 3 min away")).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Recheck' })).toBeOnTheScreen();
});

test('the map highlights the current leg and centers on the rider', async () => {
  plan();
  await render(<TripScreen />);

  expect(useMapScene.getState().routes.map(({ state }) => state)).toEqual([
    RouteState.Active,
    RouteState.Upcoming,
    RouteState.Upcoming,
  ]);
  await waitFor(() =>
    expect(useMapScene.getState().camera).toEqual({
      kind: CameraKind.Center,
      at: LOOP,
      spanMeters: 600,
    }),
  );

  await moveTo(PICKUP_AT);

  expect(useMapScene.getState().routes.map(({ state }) => state)).toEqual([
    RouteState.Completed,
    RouteState.Active,
    RouteState.Upcoming,
  ]);
});

test('the last walk starts at the dock', async () => {
  useTripStore.getState().begin(activeTrip({ phase: TripPhase.WalkToDestination }));
  await render(<TripScreen />);

  await moveTo(north(DROPOFF_AT, 10));

  expect(screen.getByText('Dock your bike')).toBeOnTheScreen();
  expect(screen.getByText('Ride done · 9 min, 1.5 mi')).toBeOnTheScreen();
  expect(screen.getByText('LEG 3 OF 3 · WALK TO WORK')).toBeOnTheScreen();
  expect(screen.getByText('Dock at Wells St & Hubbard St')).toBeOnTheScreen();
  expect(screen.getByText('6 open')).toBeOnTheScreen();
});

test('arriving opens the arrival screen', async () => {
  useTripStore.getState().begin(activeTrip({ phase: TripPhase.WalkToDestination }));
  await render(<TripScreen />);

  await moveTo(NAVY_PIER);

  expect(router.replace).toHaveBeenCalledWith('/arrived');
  expect(useTripStore.getState().trip?.phase).toBe(TripPhase.Arrived);
});

test('"Save trip" opens the save sheet, and a saved commute stays with the trip', async () => {
  useJourney.getState().setRequest(fromMyLocation());
  useTripStore.getState().begin(activeTrip({ phase: TripPhase.Ride }));
  await render(<TripScreen />);
  await moveTo(north(PICKUP_AT, 300));

  await fireEvent.press(screen.getByRole('button', { name: 'Save trip' }));
  expect(router.push).toHaveBeenCalledWith('/save-commute');

  await act(async () => useJourney.getState().associateCommute('c9'));

  expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled();
  expect(useTripStore.getState().trip?.request.commuteId).toBe('c9');
});

test('closing asks first; ending deletes the saved trip and goes home', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  plan();
  await render(<TripScreen />);
  await waitFor(async () => expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).not.toBeNull());

  await fireEvent.press(screen.getByRole('button', { name: 'End trip' }));

  const [title, , buttons] = alert.mock.calls[0] ?? [];
  expect(title).toBe('End this trip?');
  expect(buttons?.map(({ text, style }: AlertButton) => [text, style])).toEqual([
    ['Keep going', 'cancel'],
    ['End trip', 'destructive'],
  ]);
  const end = buttons?.find(({ style }: AlertButton) => style === 'destructive');
  await act(async () => end?.onPress?.());

  expect(router.dismissTo).toHaveBeenCalledWith('/');
  expect(useTripStore.getState().trip).toBeNull();
  expect(useJourney.getState().request).toBeNull();
  await waitFor(async () => expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull());
});

test('a new trip checks the same pickup independently and ignores the earlier answer', async () => {
  let finish!: (result: ReturnType<typeof answer>) => void;
  const pending = new Promise<ReturnType<typeof answer>>((resolve) => {
    finish = resolve;
  });
  jest
    .mocked(api.station)
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(answer(pickupStation({ bikes: 8, meetsThreshold: true })));
  plan();
  const first = await render(<TripScreen />);
  await first.unmount();
  useTripStore.getState().clear();

  plan();
  await render(<TripScreen />);
  await act(async () => finish(answer(pickupStation({ bikes: 3, meetsThreshold: true }))));

  expect(api.station).toHaveBeenCalledTimes(2);
  expect(useTripStore.getState().trip?.pickup.bikes).toBe(8);
});

test.each([
  ['Unlock in Divvy', 'Divvy'],
  ['Navigate', 'Apple Maps'],
])('failed %s keeps the walk active on the next return', async (button, app) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('no handler'));
  plan();
  await render(<TripScreen />);
  await fireEvent.press(screen.getByRole('button', { name: button }));

  expect(useTripStore.getState().trip?.pendingHandoff).toBeNull();
  expect(alert).toHaveBeenCalledWith("Couldn't open " + app, expect.stringContaining('try again'));
  await returnToApp();
  expect(alert).toHaveBeenCalledTimes(1);
  expect(useTripStore.getState().trip?.phase).toBe(TripPhase.WalkToPickup);
  expect(screen.getByRole('button', { name: button })).toBeOnTheScreen();
});

test.each(['failed', 'stale'])(
  'a %s check replaces the previous ride confirmation with a warning',
  async (status) => {
    plan();
    await render(<TripScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Unlock in Divvy' }));
    await confirmUnlock();
    expect(screen.getByText("Welcome back — you're riding")).toBeOnTheScreen();

    if (status === 'failed') {
      jest.mocked(api.station).mockRejectedValueOnce(new Error('offline'));
    } else {
      jest.mocked(api.station).mockResolvedValueOnce({
        station: dropoffStation({ meetsThreshold: true }),
        snapshot: { ...SNAPSHOT, stale: true },
      });
    }
    await returnToApp();

    expect(screen.queryByText("Welcome back — you're riding")).toBeNull();
    expect(screen.getByRole('button', { name: 'Recheck' })).toBeOnTheScreen();
  },
);

test('a failed check removes an outdated switch proposal', async () => {
  dropoffFillsUp(250);
  await startRiding();
  expect(screen.getByRole('button', { name: 'Switch' })).toBeOnTheScreen();
  jest.mocked(api.station).mockRejectedValueOnce(new Error('offline'));
  await returnToApp();

  expect(screen.queryByRole('button', { name: 'Switch' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Recheck' })).toBeOnTheScreen();
});

test.each(['cached fix', 'permission loss'])(
  'guidance pauses at the last fresh turn on %s',
  async (cause) => {
    plan(tripWithSteps());
    await render(<TripScreen />);
    await moveTo({ lat: PICKUP_AT.lat, lng: LOOP.lng });
    expect(screen.getAllByText('Turn left onto Monroe St')).toHaveLength(2);

    if (cause === 'cached fix') {
      await moveTo(LOOP, 60_000);
    } else {
      await act(async () => useLocationStore.getState().setPermission(LocationPermission.Denied));
    }
    expect(screen.getAllByText('Turn left onto Monroe St')).toHaveLength(2);

    await moveTo(LOOP);
    expect(screen.getAllByText('Head north on Clark St')).toHaveLength(2);
  },
);
