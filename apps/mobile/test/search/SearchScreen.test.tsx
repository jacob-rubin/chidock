import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useApi } from '../../src/api/ApiProvider';
import { ApiFailure, ApiFailureKind } from '../../src/api/errors';
import type { Place } from '../../src/api/types';
import { OriginKind, useJourney } from '../../src/journey/journey';
import { LocationBinder } from '../../src/location/LocationBinder';
import { resetLocationPermission } from '../../src/location/permission';
import { resetCurrentPosition } from '../../src/location/position';
import { SearchScreen } from '../../src/search/SearchScreen';
import { useCommutesStore } from '../../src/storage/commutesStore';
import type { Commute } from '../../src/storage/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../src/api/ApiProvider', () => ({ useApi: jest.fn() }));

const LOOP = { lat: 41.8781, lng: -87.6298 };

const homeToWork: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 },
  destination: { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 },
  createdAt: '2026-11-27T12:00:00.000Z',
};

const unionStation: Place = {
  name: 'Union Station',
  address: '225 S Canal St',
  lat: 41.8786,
  lng: -87.6403,
};
const unionPark: Place = { name: 'Union Park', address: null, lat: 41.8846, lng: -87.6669 };

const searchPlaces = jest.fn();
let client: QueryClient;

async function renderSearch() {
  await render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <SearchScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(Location.getLastKnownPositionAsync).toHaveBeenCalled());
}

async function type(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Search for a place'), text);
}

async function wait(ms: number) {
  await act(async () => jest.advanceTimersByTime(ms));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  searchPlaces.mockResolvedValue([unionStation, unionPark]);
  jest.mocked(useApi).mockReturnValue({ searchPlaces } as unknown as ReturnType<typeof useApi>);
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: {
      latitude: LOOP.lat,
      longitude: LOOP.lng,
      altitude: null,
      accuracy: 10,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: Date.now(),
  });
  resetLocationPermission();
  resetCurrentPosition();
  useJourney.getState().clear();
  useCommutesStore.setState({ commutes: [homeToWork] });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test('shows saved places before typing and closes on Cancel', async () => {
  await renderSearch();

  expect(screen.getByText('Saved')).toBeOnTheScreen();
  expect(screen.getByText('Home')).toBeOnTheScreen();
  expect(screen.getByText('Work')).toBeOnTheScreen();
  expect(screen.queryByText('Places')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('sends no request for one character', async () => {
  await renderSearch();

  await type('U');
  await wait(1000);

  expect(searchPlaces).not.toHaveBeenCalled();
});

test('sends one request 300 ms after typing stops', async () => {
  await renderSearch();

  await type('Un');
  await wait(100);
  await type('Uni');
  await wait(100);
  await type('Union');
  await wait(299);
  expect(searchPlaces).not.toHaveBeenCalled();

  await wait(1);
  await waitFor(() => expect(searchPlaces).toHaveBeenCalledTimes(1));
  expect(searchPlaces).toHaveBeenCalledWith({ query: 'Union', near: { lat: 41.878, lng: -87.63 } });
});

test('lists places with address and distance, and the footer', async () => {
  await renderSearch();

  await type('Union');
  await wait(300);

  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
  expect(screen.getByText('Places')).toBeOnTheScreen();
  expect(screen.getByText('225 S Canal St')).toBeOnTheScreen();
  expect(screen.getByText('870 m')).toBeOnTheScreen();
  expect(screen.getByText('Union Park')).toBeOnTheScreen();
  expect(screen.getByText('Results near Chicago')).toBeOnTheScreen();
});

test('filters saved places and shows their detail and distance', async () => {
  searchPlaces.mockResolvedValue([]);
  await renderSearch();

  await type('wor');

  expect(screen.queryByText('Home')).toBeNull();
  expect(screen.getByText('Work')).toBeOnTheScreen();
  expect(screen.getByText('River North · 1.6 km')).toBeOnTheScreen();
});

test('a new query shows Searching instead of the previous places', async () => {
  await renderSearch();
  await type('Union');
  await wait(300);
  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());

  let resolve: (places: Place[]) => void = () => undefined;
  searchPlaces.mockReturnValue(new Promise<Place[]>((done) => (resolve = done)));
  await type('Millenium');
  await wait(300);

  expect(screen.getByText('Searching…')).toBeOnTheScreen();
  expect(screen.queryByText('Union Station')).toBeNull();
  expect(screen.queryByText('Results near Chicago')).toBeNull();

  await act(async () =>
    resolve([{ name: 'Millennium Park', address: null, lat: 41.88, lng: -87.62 }]),
  );
  await waitFor(() => expect(screen.getByText('Millennium Park')).toBeOnTheScreen());
});

test('shows "Searching…" and then "No places found"', async () => {
  let resolve: (places: Place[]) => void = () => undefined;
  searchPlaces.mockReturnValue(new Promise<Place[]>((done) => (resolve = done)));
  await renderSearch();

  await type('Zzyzx');
  await wait(300);
  expect(screen.getByText('Searching…')).toBeOnTheScreen();

  await act(async () => resolve([]));
  await waitFor(() => expect(screen.getByText('No places found')).toBeOnTheScreen());
  expect(screen.queryByText('Results near Chicago')).toBeNull();
});

test('offers to try again when search fails', async () => {
  searchPlaces.mockRejectedValue(new ApiFailure(ApiFailureKind.Unavailable, 503, null));
  await renderSearch();

  await type('Union');
  await wait(300);

  await waitFor(() =>
    expect(screen.getByText("Search isn't available right now.")).toBeOnTheScreen(),
  );
  searchPlaces.mockResolvedValue([unionStation]);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
});

test('choosing a place starts a journey from the current location', async () => {
  await renderSearch();
  await type('Union');
  await wait(300);
  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());

  await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));

  expect(useJourney.getState().request).toEqual({
    origin: { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, ...LOOP },
    destination: {
      label: 'Union Station',
      detail: '225 S Canal St',
      lat: unionStation.lat,
      lng: unionStation.lng,
    },
    commuteId: null,
  });
  expect(router.navigate).toHaveBeenCalledWith('/results');
});

test('a stale fix after travel keeps the destination and asks for a start', async () => {
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: {
      latitude: 41.8,
      longitude: -87.7,
      altitude: null,
      accuracy: 10,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: Date.now() - 30 * 60 * 1000,
  });
  jest.mocked(Location.watchPositionAsync).mockResolvedValue({ remove: jest.fn() });
  await renderSearch();
  await type('Union');
  await wait(300);
  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());

  await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));

  expect(useJourney.getState().request).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith({
    pathname: '/plan',
    params: {
      purpose: 'ride',
      toLabel: 'Union Station',
      toDetail: '225 S Canal St',
      toLat: String(unionStation.lat),
      toLng: String(unionStation.lng),
    },
  });
});

test('a watch that never produces a fix asks for a starting address', async () => {
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(Location.watchPositionAsync).mockResolvedValue({ remove: jest.fn() });
  await renderSearch();

  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));

  expect(useJourney.getState().request).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith({
    pathname: '/plan',
    params: {
      purpose: 'ride',
      toLabel: 'Work',
      toDetail: 'River North',
      toLat: String(homeToWork.destination.lat),
      toLng: String(homeToWork.destination.lng),
    },
  });
});

test('choosing a saved place uses its label and detail', async () => {
  await renderSearch();

  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));

  expect(useJourney.getState().request?.destination).toEqual(homeToWork.destination);
  expect(router.navigate).toHaveBeenCalledWith('/results');
});
