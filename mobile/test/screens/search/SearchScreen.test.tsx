import { useLocationStore } from '@/stores/locationStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { api } from '@/services/api/client';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import type { Place } from '@/services/api/types';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { grantLocation } from '@/test/helpers/location';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { SearchScreen } from '@/screens/search/SearchScreen';
import { useCommutesStore } from '@/stores/commutesStore';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { SavedPlaceKind } from '@/types/savedPlace';
import type { Commute } from '@/types/commuteTypes';
import { CameraKind, MarkerKind } from '@/types/mapTypes';
import type { PlaceDetails } from '@/types/placeDetails';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useIsFocused: () => true,
  router: { back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() },
}));

const LOOP = { lat: 41.8781, lng: -87.6298 };

const homeToWork: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { kind: SavedPlaceKind.PlaceId, id: 'I-HOME' },
  destination: { kind: SavedPlaceKind.PlaceId, id: 'I-WORK' },
  createdAt: '2026-11-27T12:00:00.000Z',
};

const unionStation: Place = {
  id: 'I-STATION',
  name: 'Union Station',
  address: '225 S Canal St',
  lat: 41.8786,
  lng: -87.6403,
};
const unionPark: Place = {
  id: 'I-PARK',
  name: 'Union Park',
  address: null,
  lat: 41.8846,
  lng: -87.6669,
};

const library: PlaceDetails = {
  id: 'I-LIBRARY',
  label: 'Library',
  detail: 'West Loop',
  lat: 41.8826,
  lng: -87.6476,
};
const cafe: PlaceDetails = {
  id: 'I-CAFE',
  label: 'Cafe',
  detail: 'River North',
  lat: 41.8925,
  lng: -87.6341,
};
const recentStation: PlaceDetails = {
  id: 'I-STATION',
  label: unionStation.name,
  detail: unionStation.address,
  lat: unionStation.lat,
  lng: unionStation.lng,
};

/** Saves the places as recents and makes Apple's lookup return them. */
function setRecent(...places: PlaceDetails[]) {
  useRecentPlacesStore.setState({ ids: places.map(({ id }) => id!) });
  lookupPlaces.mockImplementation(async (ids) =>
    [...places, recentStation, library, cafe]
      .filter(({ id }) => ids.includes(id!))
      .map(({ id, label, detail, lat, lng }) => ({
        id: id!,
        name: label,
        address: detail,
        lat,
        lng,
      })),
  );
}
const recentIds = () => useRecentPlacesStore.getState().ids;

let lookupPlaces: jest.SpiedFunction<typeof api.lookupPlaces>;
let searchPlaces: jest.SpiedFunction<typeof api.searchPlaces>;
let client: QueryClient;

async function renderSearch() {
  await render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <SearchScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(Location.getLastKnownPositionAsync).toHaveBeenCalled());
  await act(async () => undefined);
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
  searchPlaces = jest.spyOn(api, 'searchPlaces').mockResolvedValue([unionStation, unionPark]);
  grantLocation(LOOP);
  useLocationStore.setState(useLocationStore.getInitialState());
  useJourney.getState().clear();
  useMapScene.setState({ ...EMPTY_SCENE, owner: null });
  useCommutesStore.setState({ commutes: [homeToWork] });
  lookupPlaces = jest.spyOn(api, 'lookupPlaces');
  setRecent(library, cafe);
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('shows recent places instead of commute ends before typing and closes on Cancel', async () => {
  await renderSearch();

  expect(screen.getByText('Recent')).toBeOnTheScreen();
  expect(screen.getByText('Library')).toBeOnTheScreen();
  expect(screen.getByText('Cafe')).toBeOnTheScreen();
  expect(screen.queryByText('Home')).toBeNull();
  expect(screen.queryByText('Work')).toBeNull();
  expect(screen.queryByText('Places')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

const pins = () =>
  useMapScene
    .getState()
    .markers.map((marker) =>
      marker.kind === MarkerKind.SearchResult ? [marker.number, marker.at] : marker.kind,
    );
const at = ({ lat, lng }: { lat: number; lng: number }) => ({ lat, lng });

test('shows every listed place on the map with the number from its row', async () => {
  await renderSearch();
  expect(pins()).toEqual([
    [1, at(library)],
    [2, at(cafe)],
  ]);
  expect(screen.getByText('1')).toBeOnTheScreen();
  expect(screen.getByText('2')).toBeOnTheScreen();

  await act(async () => setRecent(library));
  searchPlaces.mockResolvedValue([unionPark]);
  await type('Libr');
  await wait(300);
  await screen.findByText('Union Park');
  expect(pins()).toEqual([
    [1, at(library)],
    [2, at(unionPark)],
  ]);
  expect(useMapScene.getState().camera).toMatchObject({
    kind: CameraKind.Fit,
    points: [at(library), at(unionPark)],
  });
});

test('centers the map on the rider when nothing is listed', async () => {
  setRecent();
  await renderSearch();
  await waitFor(() =>
    expect(useMapScene.getState().camera).toMatchObject({ kind: CameraKind.Center, at: LOOP }),
  );
  expect(pins()).toEqual([]);
});

test('hides the Recent section until there is a recent place', async () => {
  setRecent();
  await renderSearch();

  expect(screen.queryByText('Recent')).toBeNull();
});

test('deletes a recent place', async () => {
  await renderSearch();

  await fireEvent.press(screen.getAllByRole('button', { name: 'Delete' })[0]!);

  expect(screen.queryByText('Library')).toBeNull();
  expect(screen.getByText('Cafe')).toBeOnTheScreen();
  expect(recentIds()).toEqual(['I-CAFE']);
  expect(router.dismissTo).not.toHaveBeenCalled();
});

test('hides recent places when their lookup fails, and typing still works', async () => {
  lookupPlaces.mockRejectedValue(new ApiFailure(ApiFailureKind.Offline, null, null));
  await renderSearch();
  expect(lookupPlaces).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Recent')).toBeNull();

  await type('Union');
  await wait(300);
  expect(await screen.findByText('Union Station')).toBeOnTheScreen();
  expect(recentIds()).toEqual(['I-LIBRARY', 'I-CAFE']);
});

test('waits for storage when Search opens before the recent places have loaded', async () => {
  const { persist } = useRecentPlacesStore;
  let finishLoading: () => void = () => undefined;
  const hasHydrated = jest.spyOn(persist, 'hasHydrated').mockReturnValue(false);
  jest.spyOn(persist, 'onFinishHydration').mockImplementation((listener) => {
    finishLoading = () => listener(useRecentPlacesStore.getState());
    return () => undefined;
  });
  useRecentPlacesStore.setState({ ids: [] });
  await renderSearch();
  expect(lookupPlaces).not.toHaveBeenCalled();

  await act(async () => {
    hasHydrated.mockReturnValue(true);
    setRecent(library);
    finishLoading();
  });
  expect(await screen.findByText('Library')).toBeOnTheScreen();
  expect(lookupPlaces).toHaveBeenCalledTimes(1);
});

test('looks recent places up once per visit, even after deleting one', async () => {
  await renderSearch();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Delete' })[0]!);
  expect(lookupPlaces).toHaveBeenCalledTimes(1);
  expect(lookupPlaces).toHaveBeenCalledWith(['I-LIBRARY', 'I-CAFE']);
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
  expect(screen.getByText('0.5 mi')).toBeOnTheScreen();
  expect(screen.getByText('Union Park')).toBeOnTheScreen();
  expect(screen.getByText('Results near Chicago')).toBeOnTheScreen();
});

test('filters recent places and shows their detail and distance', async () => {
  searchPlaces.mockResolvedValue([]);
  await renderSearch();

  await type('caf');

  expect(screen.queryByText('Library')).toBeNull();
  expect(screen.getByText('Cafe')).toBeOnTheScreen();
  expect(screen.getByText('River North')).toBeOnTheScreen();
  expect(screen.getByText('1.0 mi')).toBeOnTheScreen();
});

test('leaves a matching recent place out of the results', async () => {
  setRecent(recentStation);
  await renderSearch();

  await type('Union');
  await wait(300);

  await waitFor(() => expect(screen.getByText('Union Park')).toBeOnTheScreen());
  expect(screen.getAllByRole('button', { name: 'Union Station' })).toHaveLength(1);
});

test('selects the stored place when a search result matches it', async () => {
  const previous = { ...recentStation, detail: null, lat: recentStation.lat + 0.0001 };
  setRecent(previous);
  await renderSearch();
  await type(unionStation.name);
  await wait(300);
  await screen.findByText(unionPark.name);

  expect(recentIds()).toEqual([previous.id]);
  await fireEvent.press(screen.getByRole('button', { name: unionStation.name }));

  expect(useJourney.getState().request?.destination).toEqual(previous);
  expect(recentIds()).toEqual([previous.id]);
});

test('deleting a recent place removes only the selected history entry', async () => {
  // The live result is within 50 m of both entries, which are over 50 m apart.
  const first = { ...recentStation, id: 'I-FIRST', lat: recentStation.lat + 0.0003 };
  const second = { ...recentStation, id: 'I-SECOND', lat: recentStation.lat - 0.0003 };
  setRecent(first, second);
  await renderSearch();
  await type(unionStation.name);
  await wait(300);
  await screen.findByText(unionPark.name);

  await fireEvent.press(screen.getAllByRole('button', { name: 'Delete' })[0]!);

  expect(recentIds()).toEqual([second.id]);
});

test('shows no Places section when the only result is already under Recent', async () => {
  searchPlaces.mockResolvedValue([unionStation]);
  setRecent(recentStation);
  await renderSearch();

  await type('Union');
  await wait(300);

  await waitFor(() => expect(screen.queryByText('Places')).toBeNull());
  expect(searchPlaces).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('No places found')).toBeNull();
  expect(screen.getByText('Union Station')).toBeOnTheScreen();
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
    resolve([{ id: null, name: 'Millennium Park', address: null, lat: 41.88, lng: -87.62 }]),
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
      id: 'I-STATION',
      label: 'Union Station',
      detail: '225 S Canal St',
      lat: unionStation.lat,
      lng: unionStation.lng,
    },
    commuteId: null,
  });
  expect(router.dismissTo).toHaveBeenCalledWith('/results');
  expect(router.navigate).not.toHaveBeenCalled();
  expect(recentIds()).toEqual(['I-STATION', 'I-LIBRARY', 'I-CAFE']);
});

test('remembers what the rider typed for an address without a Place ID', async () => {
  const address: Place = { ...unionStation, id: null, name: '225 S Canal St', address: 'Chicago' };
  searchPlaces.mockResolvedValue([address]);
  await renderSearch();
  await type(' 225 s canal ');
  await wait(300);
  await fireEvent.press(await screen.findByRole('button', { name: '225 S Canal St' }));

  expect(useJourney.getState().request?.destination).toEqual({
    label: '225 S Canal St',
    detail: 'Chicago',
    typed: '225 s canal',
    lat: address.lat,
    lng: address.lng,
  });
  expect(recentIds()).toEqual(['I-LIBRARY', 'I-CAFE']);
});

test('choosing a recent place uses its label and detail and moves it to the top', async () => {
  await renderSearch();

  await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));

  expect(useJourney.getState().request?.destination).toEqual(cafe);
  expect(router.dismissTo).toHaveBeenCalledWith('/results');
  expect(recentIds()).toEqual(['I-CAFE', 'I-LIBRARY']);
});

test('keeps the destination and asks for a start when permission is granted without a fix', async () => {
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  await renderSearch();
  await type('Union');
  await wait(300);
  await fireEvent.press(await screen.findByRole('button', { name: 'Union Station' }));

  expect(screen.getByLabelText('To')).toHaveDisplayValue('Union Station');
  expect(screen.getByLabelText('From')).toHaveDisplayValue('');
  expect(useJourney.getState().request).toBeNull();
  expect(recentIds()).toEqual(['I-STATION', 'I-LIBRARY', 'I-CAFE']);

  await fireEvent.press(await screen.findByRole('button', { name: 'Library' }));
  expect(useJourney.getState().request).toEqual({
    origin: { kind: OriginKind.Place, ...library },
    destination: {
      id: 'I-STATION',
      label: unionStation.name,
      detail: unionStation.address,
      lat: unionStation.lat,
      lng: unionStation.lng,
    },
    commuteId: null,
  });
  expect(router.dismissTo).toHaveBeenCalledWith('/results');
  expect(recentIds()).toEqual(['I-STATION', 'I-LIBRARY', 'I-CAFE']);
});
