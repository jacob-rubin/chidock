import type { LatLng } from '@chidock/shared/mobile';
import { useLocationStore } from '@/stores/locationStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, type AppStateStatus } from 'react-native';
import { router } from 'expo-router';
import { api } from '@/services/api/client';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import type { Station } from '@/services/api/types';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { LOOP, NAVY_PIER, OUTSIDE_CHICAGO } from '@/test/fixtures/trip';
import { roundLatLng } from '@/utils/geo/roundLatLng';
import { denyLocation, grantLocation, locationAt } from '@/test/helpers/location';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';

import { CameraKind, MarkerKind, MarkerTone } from '@/types/mapTypes';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { MAX_COMMUTE_NAME_LENGTH, MAX_COMMUTES } from '@/constants';
import { useCommutesStore } from '@/stores/commutesStore';
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settingsStore';
import type { Commute } from '@/types/commuteTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useIsFocused: jest.fn(() => true),
}));

const homeToWork: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Home', detail: 'West Loop', ...LOOP },
  destination: { label: 'Work', detail: 'River North', ...NAVY_PIER },
  createdAt: '2026-11-27T12:00:00.000Z',
};

function station(id: string, bikes: number, step: number, ebikes = 0): Station {
  return {
    id,
    name: `Station ${id}`,
    lat: LOOP.lat + 0.0005 * step,
    lng: LOOP.lng,
    capacity: 20,
    bikes,
    ebikes,
    docks: 20 - bikes,
    renting: true,
    returning: true,
    lastReportedAt: '2026-11-27T12:00:00Z',
  };
}

const stations = [2, 5, 3, 8, 11, 14].map((bikes, i) =>
  station(`s${i}`, bikes, i, i === 0 ? 1 : 0),
);
const snapshot = { fetchedAt: '2026-11-27T12:00:00Z', ageSeconds: 43, stale: false };
let nearbyStations: jest.SpiedFunction<typeof api.nearbyStations>;
let client: QueryClient;

async function reportPosition(at: LatLng, timestamp = Date.now()) {
  const report = jest.mocked(Location.watchPositionAsync).mock.calls.at(-1)![1];
  await act(async () => report(locationAt(at, timestamp)));
}

function expectCenteredOn(at: LatLng) {
  expect(useMapScene.getState().camera).toMatchObject({ kind: CameraKind.Center, at });
}

async function renderHome() {
  return render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <HomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  nearbyStations = jest.spyOn(api, 'nearbyStations').mockResolvedValue({ stations, snapshot });
  useLocationStore.setState(useLocationStore.getInitialState());
  useMapScene.setState({ ...EMPTY_SCENE, bottomInset: 0, selectedNearbyStationId: null });
  useJourney.getState().clear();
  useSettings.setState(DEFAULT_SETTINGS);
  useCommutesStore.setState({ commutes: [] });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

test('reserves the map bottom under the summary pill and locate button', async () => {
  await renderHome();
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 44 } } };
  await fireEvent(screen.getByTestId('home-bottom-controls'), 'layout', layout);
  expect(useMapScene.getState().bottomInset).toBe(52);
});

describe('commute chips', () => {
  test('render saved commutes and open results for one', async () => {
    grantLocation(LOOP);
    useCommutesStore.setState({ commutes: [homeToWork] });
    await renderHome();

    expect(screen.getByTestId('symbol-mappin.and.ellipse')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Home → Work' }));

    expect(useJourney.getState().request).toEqual({
      origin: { kind: OriginKind.Commute, ...homeToWork.origin },
      destination: homeToWork.destination,
      commuteId: 'c1',
    });
    expect(router.push).toHaveBeenCalledWith('/results');
  });

  test('"+" adds a commute until the limit', async () => {
    await renderHome();
    await fireEvent.press(screen.getByRole('button', { name: 'Add commute' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/plan', params: { purpose: 'commute' } });

    await act(async () =>
      useCommutesStore.setState({
        commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => ({
          ...homeToWork,
          id: `c${i}`,
          name: `Commute ${i}`,
        })),
      }),
    );
    expect(screen.queryByRole('button', { name: 'Add commute' })).toBeNull();
  });

  test('limit the width of a long commute name', async () => {
    const name = 'x'.repeat(MAX_COMMUTE_NAME_LENGTH);
    useCommutesStore.setState({ commutes: [{ ...homeToWork, name }] });
    await renderHome();

    expect(screen.getByText(name)).toHaveStyle({ maxWidth: 220 });
  });
});

describe('search bar', () => {
  test('opens search when location is granted', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Locate me' })).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Where to?' }));
    expect(router.push).toHaveBeenCalledWith('/search');
  });

  test('opens Plan a ride without location', async () => {
    denyLocation();
    await renderHome();
    await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());

    await fireEvent.press(screen.getByRole('button', { name: 'Where to?' }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  test('the sliders button opens Settings', async () => {
    await renderHome();

    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });
});

describe('map scene and summary', () => {
  test('shows nearby counts, the summary pill, and centers on the rider', async () => {
    grantLocation(LOOP);
    useSettings.setState({ minBikes: 3 });
    await renderHome();

    await waitFor(() => expect(screen.getByText('5 stations with bikes nearby')).toBeOnTheScreen());
    expect(screen.getByText('Within a 5-min walk · updated 40 s ago')).toBeOnTheScreen();
    const { markers, camera, dimmed } = useMapScene.getState();
    expect(markers).toHaveLength(6);
    expect(markers[0]).toEqual({
      kind: MarkerKind.NearbyStation,
      id: 's0',
      at: { lat: stations[0]!.lat, lng: stations[0]!.lng },
      count: 2,
      ebikes: 1,
      tone: MarkerTone.Muted,
    });
    expect(markers[1]).toMatchObject({ tone: MarkerTone.Normal });
    expect(camera).toEqual({ kind: CameraKind.Center, at: LOOP, spanMeters: 1200 });
    expect(dimmed).toBe(false);
  });

  test('without location, centers on the Loop and hides the pill and locate button', async () => {
    denyLocation();
    await renderHome();

    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    expect(useMapScene.getState().camera).toEqual({
      kind: CameraKind.Center,
      at: LOOP,
      spanMeters: 1200,
    });
    expect(screen.queryByText(/stations? with bikes nearby/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Locate me' })).toBeNull();
  });

  test('leaving home clears the scene', async () => {
    grantLocation(LOOP);
    const view = await renderHome();

    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    await act(async () => view.unmount());

    expect(useMapScene.getState()).toMatchObject(EMPTY_SCENE);
  });

  test('a new foreground session centers on the new fix without going back to the Loop', async () => {
    let change!: (status: AppStateStatus) => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      change = handler as typeof change;
      return { remove: jest.fn() };
    });
    grantLocation(LOOP);
    await renderHome();
    await reportPosition(LOOP);
    await act(async () => change('background'));
    grantLocation(NAVY_PIER);
    await act(async () => change('active'));
    expectCenteredOn(NAVY_PIER);
  });

  test('an old first watch reading cannot lock the map or request bikes in the wrong area', async () => {
    grantLocation(null);
    await renderHome();
    await reportPosition(LOOP, Date.now() - 120_000);
    expect(nearbyStations).not.toHaveBeenCalled();
    await reportPosition(NAVY_PIER);
    expect(nearbyStations).toHaveBeenCalledTimes(1);
    expectCenteredOn(NAVY_PIER);
  });

  test('a live fix corrects a distant cached center once without following later moves', async () => {
    grantLocation(LOOP);
    await renderHome();
    await reportPosition(NAVY_PIER);
    expectCenteredOn(NAVY_PIER);
    const camera = useMapScene.getState().camera;
    await reportPosition(LOOP);
    expect(useMapScene.getState().camera).toBe(camera);
  });

  test('after a small correction, bikes follow the rider but the camera waits for Locate me', async () => {
    grantLocation(LOOP);
    await renderHome();
    const initialCamera = useMapScene.getState().camera;
    await reportPosition({ ...LOOP, lat: LOOP.lat + 0.0002 });
    await reportPosition(NAVY_PIER);

    expect(nearbyStations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        at: { lat: 41.892, lng: -87.609 },
      }),
    );
    expect(useMapScene.getState().camera).toBe(initialCamera);
    await fireEvent.press(screen.getByRole('button', { name: 'Locate me' }));
    expectCenteredOn(NAVY_PIER);
  });

  test('an initial cached watch event does not consume the live correction', async () => {
    grantLocation(null);
    await renderHome();
    await reportPosition(LOOP, Date.now() - 20_000);
    expectCenteredOn(LOOP);
    await reportPosition(NAVY_PIER);
    expectCenteredOn(NAVY_PIER);
  });

  test('uses a live fix without querying the Loop when iOS has no cached location', async () => {
    grantLocation(null);
    await renderHome();
    expect(nearbyStations).not.toHaveBeenCalled();
    await reportPosition(NAVY_PIER);
    expect(nearbyStations).toHaveBeenCalledTimes(1);
    expect(nearbyStations).toHaveBeenCalledWith(
      expect.objectContaining({
        at: { lat: 41.892, lng: -87.609 },
      }),
    );
  });

  test('falls back after one second if no fix arrives and still accepts a late fix', async () => {
    jest.useFakeTimers();
    try {
      grantLocation(null);
      await renderHome();
      await act(async () => jest.advanceTimersByTimeAsync(999));
      expect(nearbyStations).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTimeAsync(1));
      expect(nearbyStations).toHaveBeenCalledTimes(1);
      expectCenteredOn(LOOP);
      await reportPosition(NAVY_PIER);
      expect(nearbyStations).toHaveBeenCalledTimes(2);
      expectCenteredOn(NAVY_PIER);
    } finally {
      jest.useRealTimers();
    }
  });

  test('a later position fix keeps the markers and the camera', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    const camera = useMapScene.getState().camera;
    await reportPosition({ ...LOOP, lat: LOOP.lat + 0.0002 });
    expect(useMapScene.getState().markers).toHaveLength(6);
    expect(useMapScene.getState().camera).toBe(camera);
  });

  test('the locate button recenters on the rider', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Locate me' })).toBeOnTheScreen(),
    );
    const before = useMapScene.getState().camera;

    await fireEvent.press(screen.getByRole('button', { name: 'Locate me' }));

    const after = useMapScene.getState().camera;
    expect(after).toEqual({ kind: CameraKind.Center, at: LOOP, spanMeters: 1200 });
    expect(after).not.toBe(before);
  });

  test('fetches nearby stations once using a non-Loop rider position', async () => {
    grantLocation(NAVY_PIER);
    await renderHome();

    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(1));
    expect(nearbyStations).toHaveBeenCalledWith({
      at: { lat: 41.892, lng: -87.609 },
      mode: 'pickup',
      min: 0,
      limit: 20,
    });
  });

  test('shows a loading pill while initial station data is pending', async () => {
    grantLocation(LOOP);
    nearbyStations.mockImplementation(() => new Promise(() => undefined));
    await renderHome();

    expect(screen.getByText('Loading nearby stations…')).toBeOnTheScreen();
    expect(screen.getByText('Checking live bike counts')).toBeOnTheScreen();
  });

  test('without location, shows the loading pill only until station data arrives', async () => {
    denyLocation();
    let respond!: (data: Awaited<ReturnType<typeof api.nearbyStations>>) => void;
    nearbyStations.mockImplementation(
      () =>
        new Promise((resolve) => {
          respond = resolve;
        }),
    );
    await renderHome();
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Loading nearby stations…')).toBeOnTheScreen();

    await act(async () => respond({ stations, snapshot }));
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    expect(screen.queryByText('Loading nearby stations…')).toBeNull();
  });

  test('waits for a slow permission check and cached fix instead of loading the Loop', async () => {
    jest.useFakeTimers();
    try {
      grantLocation(NAVY_PIER);
      const permission = await Location.getForegroundPermissionsAsync();
      const cached = await Location.getLastKnownPositionAsync();
      jest
        .mocked(Location.getForegroundPermissionsAsync)
        .mockImplementation(
          () => new Promise((resolve) => setTimeout(() => resolve(permission), 100)),
        );
      jest
        .mocked(Location.getLastKnownPositionAsync)
        .mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(cached), 200)));
      await renderHome();
      // Two steps, so anything rendered before the cached fix arrives is seen.
      await act(async () => jest.advanceTimersByTimeAsync(275));
      await act(async () => jest.advanceTimersByTimeAsync(125));

      expect(nearbyStations.mock.calls.map(([query]) => query.at)).toEqual([
        { lat: 41.892, lng: -87.609 },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('station preview', () => {
  test('selecting a nearby station shows its name and counts and hides Home chrome', async () => {
    grantLocation(LOOP);
    useSettings.setState({ minBikes: 3 });
    await renderHome();
    await waitFor(() => expect(screen.getByText('5 stations with bikes nearby')).toBeOnTheScreen());

    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's0' }));

    expect(screen.getByText('Station s0')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 classic')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 e-bike')).toBeOnTheScreen();
    expect(screen.getByLabelText('18 open docks')).toBeOnTheScreen();
    expect(screen.queryByText('5 stations with bikes nearby')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Locate me' })).toBeNull();
  });

  test('Close restores the summary pill and Locate button', async () => {
    grantLocation(LOOP);
    useSettings.setState({ minBikes: 3 });
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's0' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Station s0')).toBeNull();
    expect(screen.getByText('5 stations with bikes nearby')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Locate me' })).toBeOnTheScreen();
    expect(useMapScene.getState().selectedNearbyStationId).toBeNull();
  });

  test('selecting another station switches the preview', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's0' }));

    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's1' }));

    expect(screen.queryByText('Station s0')).toBeNull();
    expect(screen.getByText('Station s1')).toBeOnTheScreen();
    expect(screen.getByLabelText('5 classic')).toBeOnTheScreen();
    expect(screen.getByLabelText('0 e-bike')).toBeOnTheScreen();
    expect(screen.getByLabelText('15 open docks')).toBeOnTheScreen();
  });

  test('a nearby refresh updates the open preview counts', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's0' }));
    nearbyStations.mockResolvedValue({
      stations: [station('s0', 9, 0, 4), ...stations.slice(1)],
      snapshot,
    });

    await act(async () => {
      await client.refetchQueries();
    });

    await waitFor(() => expect(screen.getByLabelText('5 classic')).toBeOnTheScreen());
    expect(screen.getByLabelText('4 e-bike')).toBeOnTheScreen();
    expect(screen.getByLabelText('11 open docks')).toBeOnTheScreen();
    expect(screen.getByText('Station s0')).toBeOnTheScreen();
  });

  test('closes the preview when the selected station leaves the nearby list', async () => {
    grantLocation(LOOP);
    useSettings.setState({ minBikes: 3 });
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    await act(async () => useMapScene.setState({ selectedNearbyStationId: 's0' }));
    nearbyStations.mockResolvedValue({ stations: stations.slice(1), snapshot });

    await act(async () => {
      await client.refetchQueries();
    });

    await waitFor(() => expect(screen.queryByText('Station s0')).toBeNull());
    expect(screen.getByText('5 stations with bikes nearby')).toBeOnTheScreen();
    expect(useMapScene.getState().selectedNearbyStationId).toBeNull();
  });
});

describe('edge states', () => {
  test('stale data shows the banner, gray counts, and the gray pill; refresh refetches', async () => {
    grantLocation(LOOP);
    nearbyStations.mockResolvedValue({
      stations,
      snapshot: { ...snapshot, ageSeconds: 840, stale: true },
    });
    await renderHome();

    await waitFor(() => expect(screen.getByText('Counts shown in gray')).toBeOnTheScreen());
    expect(screen.getByText('Data may be outdated')).toBeOnTheScreen();
    expect(screen.getByText('Station counts last updated 14 min ago')).toBeOnTheScreen();
    expect(screen.getByText('Check the dock before you rely on them')).toBeOnTheScreen();
    const muted = expect.objectContaining({ tone: MarkerTone.Muted });
    expect(useMapScene.getState().markers).toEqual(stations.map(() => muted));

    await fireEvent.press(screen.getByRole('button', { name: 'Refresh station data' }));
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(2));
  });

  test('an unreachable API dims the map and offers to try again', async () => {
    grantLocation(LOOP);
    useCommutesStore.setState({ commutes: [homeToWork] });
    nearbyStations.mockRejectedValue(new ApiFailure(ApiFailureKind.Offline, null, null));
    await renderHome();

    await waitFor(() => expect(screen.getByText("Can't reach ChiDock")).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: 'Home → Work' })).toBeNull();
    expect(screen.queryByText(/stations? with bikes nearby/)).toBeNull();
    expect(useMapScene.getState()).toMatchObject({ markers: [], dimmed: true });
    expect(screen.getByRole('button', { name: 'Where to?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(router.push).toHaveBeenCalledWith('/settings');

    nearbyStations.mockResolvedValue({ stations, snapshot });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByText("Can't reach ChiDock")).toBeNull());
    expect(nearbyStations).toHaveBeenCalledTimes(2);
    expect(useMapScene.getState()).toMatchObject({ dimmed: false });
    expect(useMapScene.getState().markers).toHaveLength(6);
  });
});

describe('outside Chicago', () => {
  test('shows the Loop with a notice and asks for a start', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    await renderHome();

    expect(await screen.findByText("You're outside Chicago")).toBeOnTheScreen();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    expectCenteredOn(LOOP);
    expect(nearbyStations).toHaveBeenCalledTimes(1);
    expect(nearbyStations).toHaveBeenCalledWith(expect.objectContaining({ at: roundLatLng(LOOP) }));
    expect(screen.queryByText(/stations? with bikes nearby/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Locate me' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Where to?' }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  test('has no notice in Chicago', async () => {
    grantLocation(LOOP);
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    expect(screen.queryByText("You're outside Chicago")).toBeNull();
  });

  test('a live fix in Chicago replaces a distant cached one', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    await renderHome();
    await screen.findByText("You're outside Chicago");
    await reportPosition(NAVY_PIER);
    expect(screen.queryByText("You're outside Chicago")).toBeNull();
    expectCenteredOn(NAVY_PIER);
  });

  test('keeps the Loop markers without counting them near a new location', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    await renderHome();
    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(6));
    nearbyStations.mockImplementationOnce(() => new Promise(() => undefined));

    await reportPosition(NAVY_PIER);

    expect(nearbyStations).toHaveBeenCalledTimes(2);
    expect(useMapScene.getState().markers).toHaveLength(6);
    expect(screen.queryByText(/stations? with bikes nearby/)).toBeNull();
  });

  test('an unreachable API shows only the error card', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    nearbyStations.mockRejectedValue(new ApiFailure(ApiFailureKind.Offline, null, null));
    await renderHome();
    expect(await screen.findByText("Can't reach ChiDock")).toBeOnTheScreen();
    expect(screen.queryByText("You're outside Chicago")).toBeNull();
  });
});
