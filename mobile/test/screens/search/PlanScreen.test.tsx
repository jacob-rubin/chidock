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
import { LOOP, OUTSIDE_CHICAGO } from '@/test/fixtures/trip';
import { roundLatLng } from '@/utils/geo/roundLatLng';
import { grantLocation } from '@/test/helpers/location';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { PlanScreen } from '@/screens/search/PlanScreen';
import { useSavedPlacesStore } from '@/stores/savedPlacesStore';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import type { SavedDestination } from '@/types/savedPlaceTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const workPlace = {
  label: '433 W Van Buren St',
  detail: 'River North',
  lat: 41.8925,
  lng: -87.6341,
};
const library = { label: 'Library', detail: 'Pilsen', lat: 41.8579, lng: -87.6612 };
const cafe = { label: 'Cafe', detail: 'Uptown', lat: 41.9654, lng: -87.6533 };

const savedWork: SavedDestination = {
  id: 'sp-1',
  name: 'Work',
  place: workPlace,
  createdAt: '2026-12-31T12:00:00.000Z',
};

const unionStation: Place = {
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

async function renderPlan(params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  await render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <PlanScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled());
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
  permission('denied');
  useLocationStore.setState(useLocationStore.getInitialState());
  useJourney.getState().clear();
  useSavedPlacesStore.setState({ savedPlaces: [savedWork] });
  useRecentPlacesStore.setState({ places: [library, cafe] });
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
    expect(screen.queryByText('Work')).toBeNull();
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

  test('suggests places for the focused field after 2 characters and keeps suggestion selectable after blur', async () => {
    await renderPlan();

    await fireEvent(fromField(), 'focus');
    await fireEvent.changeText(fromField(), 'U');
    await wait(1000);
    expect(searchPlaces).not.toHaveBeenCalled();

    await fireEvent.changeText(fromField(), 'Union');
    await wait(300);
    await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
    expect(searchPlaces).toHaveBeenCalledWith({
      query: 'Union',
      near: { lat: 41.878, lng: -87.63 },
    });

    await fireEvent(fromField(), 'blur');
    await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));
    expect(fromField()).toHaveDisplayValue('Union Station');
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
    expect(useRecentPlacesStore.getState().places).toEqual([library, cafe]);

    await fireEvent(toField(), 'focus');
    await fireEvent.changeText(toField(), 'Union');
    await wait(300);
    await fireEvent.press(await screen.findByRole('button', { name: 'Union Station' }));

    expect(useRecentPlacesStore.getState().places.map(({ label }) => label)).toEqual([
      'Union Station',
      'Library',
      'Cafe',
    ]);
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
        label: 'Union Station',
        detail: '225 S Canal St',
        lat: unionStation.lat,
        lng: unionStation.lng,
      },
      destination: cafe,
    });
    expect(router.dismissTo).toHaveBeenCalledWith('/results');
  });

  test('pre-fills To when opened with a savedPlaceId so the rider only picks a start', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    await renderPlan({ savedPlaceId: savedWork.id });

    expect(toField()).toHaveDisplayValue('Work');
    expect(fromField()).toHaveDisplayValue('');
    expect(screen.getByText('Enter a starting point to plan your ride.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Library' }));

    expect(useJourney.getState().request).toEqual({
      origin: { kind: OriginKind.Place, ...library },
      destination: savedWork.place,
    });
    expect(router.dismissTo).toHaveBeenCalledWith('/results');
  });

  test('always renders Plan a ride with no commute creation form', async () => {
    await renderPlan({ purpose: 'commute' });

    expect(screen.getByText('Plan a ride')).toBeOnTheScreen();
    expect(screen.queryByText('Add commute')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save commute' })).toBeNull();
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

test('a rider outside Chicago searches around the Loop, without distances', async () => {
  grantLocation(OUTSIDE_CHICAGO);
  await renderPlan();
  await fireEvent(fromField(), 'focus');
  await fireEvent.changeText(fromField(), 'Union');
  await wait(300);
  await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());

  expect(searchPlaces).toHaveBeenCalledWith(expect.objectContaining({ near: roundLatLng(LOOP) }));
  expect(screen.queryByText(/ mi$/)).toBeNull();
});
