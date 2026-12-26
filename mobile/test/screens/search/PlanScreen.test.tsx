import { useLocationStore } from '@/stores/locationStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';
import { api } from '@/services/api/client';
import type { Place } from '@/services/api/types';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { PlanScreen } from '@/screens/search/PlanScreen';
import { MAX_COMMUTES } from '@/constants';
import { useCommutesStore } from '@/stores/commutesStore';
import { useMapScene } from '@/stores/mapStore';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { SavedPlaceKind } from '@/types/savedPlace';
import type { Commute } from '@/types/commuteTypes';
import { MarkerKind } from '@/types/mapTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() },
  useIsFocused: () => true,
  useLocalSearchParams: jest.fn(() => ({})),
}));

const library = {
  id: 'I-LIBRARY',
  label: 'Library',
  detail: 'Pilsen',
  lat: 41.8579,
  lng: -87.6612,
};
const cafe = { id: 'I-CAFE', label: 'Cafe', detail: 'Uptown', lat: 41.9654, lng: -87.6533 };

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

let searchPlaces: jest.SpiedFunction<typeof api.searchPlaces>;
let client: QueryClient;

function permission(status: string) {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status } as Location.LocationPermissionResponse);
}

async function renderPlan(purpose?: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue(purpose ? { purpose } : {});
  await render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <PlanScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());
  await act(async () => undefined);
}

const fromField = () => screen.getByLabelText('From');
const toField = () => screen.getByLabelText('To');

async function wait(ms: number) {
  await act(async () => jest.advanceTimersByTime(ms));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  searchPlaces = jest.spyOn(api, 'searchPlaces').mockResolvedValue([unionStation]);
  jest.spyOn(api, 'lookupPlaces').mockResolvedValue(
    [library, cafe].map(({ label, detail, ...place }) => ({
      ...place,
      name: label,
      address: detail,
    })),
  );
  permission('denied');
  useLocationStore.setState(useLocationStore.getInitialState());
  useJourney.getState().clear();
  useCommutesStore.setState({ commutes: [homeToWork] });
  useRecentPlacesStore.setState({ ids: ['I-LIBRARY', 'I-CAFE'] });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Plan a ride', () => {
  test('explains that location is off and links to iOS Settings when denied', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderPlan();

    expect(screen.getByText('Plan a ride')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText('Location is off.')).toBeOnTheScreen());
    expect(
      screen.getByText("Tell us where you're starting and we'll find bikes near there.", {
        exact: false,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Recent')).toBeOnTheScreen();
    expect(screen.queryByText('Home')).toBeNull();
    expect(
      screen.getByText(
        "Trip mode can't follow you without location. You'll still get the stations and route.",
      ),
    ).toBeOnTheScreen();
    expect(fromField()).toHaveProp('placeholder', 'Starting address');
    expect(toField()).toHaveProp('placeholder', 'Where to?');

    await fireEvent.press(screen.getByRole('button', { name: 'Turn on in Settings' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  test('asks for location directly when it was never asked', async () => {
    permission('undetermined');
    await renderPlan();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Turn on location' })).toBeOnTheScreen(),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on location' }));
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('hides the location card and footer when location is granted', async () => {
    permission('granted');
    await renderPlan();

    await waitFor(() => expect(screen.queryByText('Location is off.')).toBeNull());
    expect(screen.queryByText(/Trip mode can't follow you/)).toBeNull();
  });

  test('says nothing about location until iOS has answered', async () => {
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockReturnValue(new Promise(() => undefined));
    await renderPlan();

    expect(screen.getByText('Plan a ride')).toBeOnTheScreen();
    expect(screen.queryByText('Location is off.')).toBeNull();
    expect(screen.queryByText(/Trip mode can't follow you/)).toBeNull();
  });

  test('suggests places for the focused field after 2 characters', async () => {
    await renderPlan();

    await fireEvent(fromField(), 'focus');
    await fireEvent.changeText(fromField(), 'U');
    await wait(1000);
    expect(searchPlaces).not.toHaveBeenCalled();

    await fireEvent.changeText(fromField(), 'Union');
    await wait(300);
    await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
    // Biased to the Loop without a position.
    expect(searchPlaces).toHaveBeenCalledWith({
      query: 'Union',
      near: { lat: 41.878, lng: -87.63 },
    });
  });

  test('shows matching recent places above the results', async () => {
    await renderPlan();

    await fireEvent(toField(), 'focus');
    await fireEvent.changeText(toField(), 'li');
    await wait(300);
    await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());

    expect(screen.getByText('Library')).toBeOnTheScreen();
    expect(screen.queryByText('Cafe')).toBeNull();
    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual([
      'Plan a ride',
      'Recent',
      'Places',
    ]);
  });

  test('adds the destination to recent places but not the start', async () => {
    await renderPlan();

    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    expect(fromField()).toHaveProp('value', 'Cafe');
    expect(useRecentPlacesStore.getState().ids).toEqual(['I-LIBRARY', 'I-CAFE']);

    await fireEvent(toField(), 'focus');
    await fireEvent.changeText(toField(), 'Union');
    await wait(300);
    await fireEvent.press(await screen.findByRole('button', { name: 'Union Station' }));

    expect(useRecentPlacesStore.getState().ids).toEqual(['I-STATION', 'I-LIBRARY', 'I-CAFE']);
  });

  test('a suggestion and a recent place make a trip request and open results', async () => {
    await renderPlan();

    await fireEvent(fromField(), 'focus');
    await fireEvent.changeText(fromField(), 'Union');
    await wait(300);
    await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));
    expect(fromField()).toHaveProp('value', 'Union Station');
    expect(router.dismissTo).not.toHaveBeenCalled();

    // Nothing focused and From is set, so the recent place fills To.
    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));

    expect(useJourney.getState().request).toEqual({
      origin: {
        kind: OriginKind.Place,
        id: 'I-STATION',
        label: 'Union Station',
        detail: '225 S Canal St',
        lat: unionStation.lat,
        lng: unionStation.lng,
      },
      destination: cafe,
      commuteId: null,
    });
    expect(router.dismissTo).toHaveBeenCalledWith('/results');
  });

  test('a recent place fills From first when nothing is focused', async () => {
    await renderPlan();

    await fireEvent.press(screen.getByRole('button', { name: 'Library' }));
    expect(fromField()).toHaveProp('value', 'Library');
    expect(toField()).toHaveProp('value', '');
  });

  test('a recent place fills the focused field', async () => {
    await renderPlan();

    await fireEvent(toField(), 'focus');
    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    expect(toField()).toHaveProp('value', 'Cafe');
    expect(fromField()).toHaveProp('value', '');
  });

  test('Cancel closes', async () => {
    await renderPlan();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('Add commute', () => {
  test('keeps a starting suggestion selectable after keyboard blur and saves it', async () => {
    await renderPlan('commute');
    await fireEvent(fromField(), 'focus');
    await fireEvent.changeText(fromField(), 'Union');
    await wait(300);
    await screen.findByText('Union Station');
    await fireEvent(fromField(), 'blur');
    await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));
    expect(fromField()).toHaveDisplayValue('Union Station');
    await fireEvent(toField(), 'focus');
    expect(screen.queryByRole('button', { name: 'Union Station' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Morning');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    expect(useCommutesStore.getState().commutes[1]).toMatchObject({
      origin: { kind: SavedPlaceKind.PlaceId, id: 'I-STATION' },
      destination: { kind: SavedPlaceKind.PlaceId, id: 'I-CAFE' },
    });
    expect(useRecentPlacesStore.getState().ids).toEqual(['I-CAFE', 'I-LIBRARY']);
  });

  test('leaves the space above the keyboard to the places while a field is active', async () => {
    await renderPlan('commute');
    await fireEvent(fromField(), 'focus');
    expect(screen.queryByLabelText('Commute name')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save commute' })).toBeNull();
    expect(screen.getByText('Library')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    expect(screen.getByLabelText('Commute name')).toBeOnTheScreen();
  });

  test('keeps the chosen start and destination on the map', async () => {
    useRecentPlacesStore.setState({ ids: ['I-LIBRARY', 'I-CAFE'] });
    await renderPlan('commute');
    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Library' }));

    expect(useMapScene.getState().markers).toEqual(
      expect.arrayContaining([
        { kind: MarkerKind.CommuteOrigin, id: 'origin', at: { lat: cafe.lat, lng: cafe.lng } },
        {
          kind: MarkerKind.Destination,
          id: 'destination',
          at: { lat: library.lat, lng: library.lng },
        },
      ]),
    );
  });

  test('saves a named commute between two places', async () => {
    await renderPlan('commute');

    expect(screen.getByText('Add commute')).toBeOnTheScreen();
    expect(screen.getByText('Recent')).toBeOnTheScreen();
    expect(screen.queryByText('Location is off.')).toBeNull();
    expect(screen.getByLabelText('Commute name')).toHaveProp('placeholder', 'Home → Work');
    expect(screen.getByRole('button', { name: 'Save commute' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Library' }));
    expect(screen.getByRole('button', { name: 'Save commute' })).toBeDisabled();
    expect(router.navigate).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Work → Home');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const saved = useCommutesStore.getState().commutes;
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({
      name: 'Work → Home',
      origin: { kind: SavedPlaceKind.PlaceId, id: 'I-CAFE' },
      destination: { kind: SavedPlaceKind.PlaceId, id: 'I-LIBRARY' },
    });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('asks for the full address when the typed words lead somewhere else', async () => {
    const address: Place = { ...unionStation, id: null, name: '225 S Canal St' };
    searchPlaces.mockResolvedValue([address]);
    await renderPlan('commute');
    await fireEvent.press(await screen.findByRole('button', { name: 'Cafe' }));
    await fireEvent(toField(), 'focus');
    await fireEvent.changeText(toField(), '225 s');
    await wait(300);
    await fireEvent.press(await screen.findByRole('button', { name: '225 S Canal St' }));
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Station');

    searchPlaces.mockResolvedValue([{ ...address, name: '225 S State St' }]);
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    expect(
      await screen.findByText(
        "What you typed doesn't lead back to this address. Type the full address and choose it again.",
      ),
    ).toBeOnTheScreen();
    expect(useCommutesStore.getState().commutes).toEqual([homeToWork]);

    searchPlaces.mockResolvedValue([address]);
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(useCommutesStore.getState().commutes[1]?.destination).toEqual({
      kind: SavedPlaceKind.TypedAddress,
      text: '225 s',
    });
  });

  test('explains the limit of 10 commutes', async () => {
    useCommutesStore.setState({
      commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => ({
        ...homeToWork,
        id: `c${i}`,
        name: `Commute ${i}`,
      })),
    });
    await renderPlan('commute');

    await fireEvent.press(screen.getByRole('button', { name: 'Library' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cafe' }));
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Another');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    expect(screen.getByText('You can save up to 10 commutes.')).toBeOnTheScreen();
    expect(useCommutesStore.getState().commutes).toHaveLength(MAX_COMMUTES);
    expect(router.back).not.toHaveBeenCalled();
  });
});
