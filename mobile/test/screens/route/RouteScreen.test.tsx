import { useLocationStore } from '@/stores/locationStore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Alert, Linking } from 'react-native';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { CameraKind, MarkerKind, RouteState, RouteStyle } from '@/types/mapTypes';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { RouteScreen } from '@/screens/route/RouteScreen';
import { useSavedPlacesStore } from '@/stores/savedPlacesStore';
import {
  DROPOFF_AT,
  fromMyLocation,
  fromTypedPlace,
  LOOP,
  NAVY_PIER,
  okTrip,
  PICKUP_AT,
} from '@/test/fixtures/trip';
import { denyLocation, grantLocation } from '@/test/helpers/location';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: { back: jest.fn(), push: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const plannedAt = new Date('2026-11-26T14:32:00Z');

async function renderRoute(request: JourneyRequest | null = fromMyLocation()) {
  if (request) {
    useJourney.getState().setRequest(request);
    useJourney.getState().selectTrip({ trip: okTrip(), minBikes: 2, minDocks: 2, plannedAt });
  }
  return render(
    <>
      <LocationBinder />
      <RouteScreen />
    </>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  useLocationStore.setState(useLocationStore.getInitialState());
  grantLocation(LOOP);
  useMapScene.setState(EMPTY_SCENE);
  useJourney.getState().clear();
  useSavedPlacesStore.setState({ savedPlaces: [] });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('without a selected trip it returns home', async () => {
  await renderRoute(null);
  expect(mockRedirect).toHaveBeenCalledWith('/');
});

test('shows the total, the arrival, and a row per leg with its start time', async () => {
  await renderRoute();

  expect(screen.getByText('14 min')).toBeOnTheScreen();
  expect(screen.getByText(/^arrive \d{1,2}:\d{2}/)).toBeOnTheScreen();
  expect(screen.getByText('1.7 mi')).toBeOnTheScreen();
  expect(screen.getByText('Walk to Clinton St & Monroe St')).toBeOnTheScreen();
  expect(screen.getByText('3 min · 0.1 mi · 8 bikes')).toBeOnTheScreen();
  expect(screen.getByText('Ride to Wells St & Hubbard St')).toBeOnTheScreen();
  expect(screen.getByText('9 min · 1.5 mi · 6 open docks')).toBeOnTheScreen();
  expect(screen.getByText('Walk to Work')).toBeOnTheScreen();
  expect(screen.getByText('2 min · 0.1 mi')).toBeOnTheScreen();
  expect(screen.getAllByText(/^\d{1,2}:\d{2}$/)).toHaveLength(3);
  expect(screen.getByText('My location')).toBeOnTheScreen();
});

test('draws the walk, ride, and walk with leg times and fits the camera to them', async () => {
  await renderRoute();

  const { routes, markers, camera } = useMapScene.getState();
  expect(routes).toEqual([
    {
      id: 'walk-0',
      style: RouteStyle.Walk,
      state: RouteState.Active,
      points: [LOOP, PICKUP_AT],
      label: '3 min',
    },
    {
      id: 'ride-1',
      style: RouteStyle.Ride,
      state: RouteState.Active,
      points: [PICKUP_AT, DROPOFF_AT],
      label: '9 min',
    },
    {
      id: 'walk-2',
      style: RouteStyle.Walk,
      state: RouteState.Active,
      points: [DROPOFF_AT, NAVY_PIER],
      label: '2 min',
    },
  ]);
  expect(markers).toEqual([
    { kind: MarkerKind.Pickup, id: 'pickup-1', at: PICKUP_AT },
    { kind: MarkerKind.Dropoff, id: 'dropoff-1', at: DROPOFF_AT },
    { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER },
  ]);
  expect(camera).toMatchObject({
    kind: CameraKind.Fit,
    points: [LOOP, PICKUP_AT, PICKUP_AT, DROPOFF_AT, DROPOFF_AT, NAVY_PIER],
  });
});

test('"Start trip" opens trip mode; the star toggles saving in one tap; back goes back', async () => {
  await renderRoute();
  await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());

  await fireEvent.press(screen.getByRole('button', { name: 'Start trip' }));
  expect(router.push).toHaveBeenCalledWith('/trip');

  await fireEvent.press(screen.getByRole('button', { name: 'Save place' }));
  expect(useSavedPlacesStore.getState().savedPlaces).toHaveLength(1);
  expect(router.push).toHaveBeenCalledTimes(1);

  const filledStar = screen.getByRole('button', { name: 'Remove saved place' });
  expect(filledStar).toBeEnabled();
  expect(filledStar).toBeSelected();

  await fireEvent.press(filledStar);
  expect(useSavedPlacesStore.getState().savedPlaces).toEqual([]);
  expect(screen.getByRole('button', { name: 'Save place' })).not.toBeSelected();

  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.back).toHaveBeenCalled();
});

test('a typed-in start shows an origin marker, and a saved destination uses its custom name', async () => {
  useSavedPlacesStore.setState({
    savedPlaces: [
      {
        id: 'sp-1',
        name: 'Office',
        place: { label: '600 E Grand Ave', detail: 'Streeterville', ...NAVY_PIER },
        createdAt: '2026-12-31T12:00:00.000Z',
      },
    ],
  });
  await renderRoute(fromTypedPlace());

  expect(screen.getByText('Office')).toBeOnTheScreen();
  expect(screen.getByText('Walk to Office')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Remove saved place' })).toBeSelected();
  expect(useMapScene.getState().markers).toEqual([
    { kind: MarkerKind.Pickup, id: 'pickup-1', at: PICKUP_AT },
    { kind: MarkerKind.Dropoff, id: 'dropoff-1', at: DROPOFF_AT },
    { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER },
    { kind: MarkerKind.Origin, id: 'origin', at: LOOP },
  ]);
});

test('alerts when tapping an unfilled star at the 10-place limit', async () => {
  useSavedPlacesStore.setState({
    savedPlaces: Array.from({ length: 10 }, (_, i) => ({
      id: `sp-${i}`,
      name: `Spot ${i}`,
      place: { label: `Spot ${i}`, detail: null, lat: 41.8 + i * 0.01, lng: -87.7 },
      createdAt: '2026-12-31T12:00:00.000Z',
    })),
  });
  await renderRoute();

  await fireEvent.press(screen.getByRole('button', { name: 'Save place' }));

  expect(Alert.alert).toHaveBeenCalledWith(
    'Saved places full',
    'You can save up to 10 places. Remove one in Settings to add another.',
  );
});

test('without location, trip mode is off and each leg opens in Apple Maps', async () => {
  denyLocation();
  await renderRoute({
    origin: { kind: OriginKind.Place, label: 'Union Station', detail: null, ...LOOP },
    destination: fromMyLocation().destination,
  });

  await waitFor(() =>
    expect(screen.getByText("Trip mode can't follow you without location.")).toBeOnTheScreen(),
  );
  expect(screen.queryByRole('button', { name: 'Start trip' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Walk to Clinton St & Monroe St' }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(
    'https://maps.apple.com/directions?source=41.878100%2C-87.629800&destination=41.880700%2C-87.641100&mode=walking',
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Ride to Wells St & Hubbard St' }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(
    'https://maps.apple.com/directions?source=41.880700%2C-87.641100&destination=41.889900%2C-87.634300&mode=cycling',
  );
});

test('leaving the route clears the scene', async () => {
  const view = await renderRoute();
  await act(async () => view.unmount());

  expect(useMapScene.getState()).toMatchObject(EMPTY_SCENE);
});
