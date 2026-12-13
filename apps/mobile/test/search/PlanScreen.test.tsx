import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';
import { useApi } from '../../src/api/ApiProvider';
import type { Place } from '../../src/api/types';
import { OriginKind, useJourney } from '../../src/journey/journey';
import { LocationBinder } from '../../src/location/LocationBinder';
import { resetLocationPermission } from '../../src/location/permission';
import { resetCurrentPosition } from '../../src/location/position';
import { PlanScreen } from '../../src/search/PlanScreen';
import { MAX_COMMUTES } from '../../src/storage/commuteRules';
import { useCommutesStore } from '../../src/storage/commutesStore';
import type { Commute } from '../../src/storage/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('../../src/api/ApiProvider', () => ({ useApi: jest.fn() }));

const home = { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 };
const work = { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 };

const homeToWork: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: home,
  destination: work,
  createdAt: '2026-11-27T12:00:00.000Z',
};

const unionStation: Place = {
  name: 'Union Station',
  address: '225 S Canal St',
  lat: 41.8786,
  lng: -87.6403,
};

const searchPlaces = jest.fn();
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
  searchPlaces.mockResolvedValue([unionStation]);
  jest.mocked(useApi).mockReturnValue({ searchPlaces } as unknown as ReturnType<typeof useApi>);
  permission('denied');
  resetLocationPermission();
  resetCurrentPosition();
  useJourney.getState().clear();
  useCommutesStore.setState({ commutes: [homeToWork] });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

describe('Plan a ride', () => {
  test('keeps a chosen destination and asks for a start when no fix arrives', async () => {
    permission('granted');
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
    jest.mocked(Location.watchPositionAsync).mockResolvedValue({ remove: jest.fn() });
    jest.mocked(useLocalSearchParams).mockReturnValue({
      purpose: 'ride',
      toLabel: 'Union Station',
      toDetail: '225 S Canal St',
      toLat: '41.8786',
      toLng: '-87.6403',
    });

    await render(
      <QueryClientProvider client={client}>
        <LocationBinder />
        <PlanScreen />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByText("We don't have a current location. Enter a starting address."),
      ).toBeOnTheScreen(),
    );
    expect(toField()).toHaveProp('value', 'Union Station');
    expect(fromField()).toHaveProp('value', '');
    expect(screen.queryByText('Location is off.')).toBeNull();
  });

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
    expect(screen.getByText('Start from a saved place')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Trip mode can't follow you without location. You'll still get the stations and route.",
      ),
    ).toBeOnTheScreen();
    expect(fromField()).toHaveProp('placeholder', 'Starting address');
    expect(toField()).toHaveProp('placeholder', 'Where to?');

    await fireEvent.press(screen.getByRole('link', { name: 'Turn on in Settings' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  test('asks for location directly when it was never asked', async () => {
    permission('undetermined');
    await renderPlan();

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Turn on location' })).toBeOnTheScreen(),
    );
    await fireEvent.press(screen.getByRole('link', { name: 'Turn on location' }));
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

  test('a suggestion and a saved place make a trip request and open results', async () => {
    await renderPlan();

    await fireEvent(fromField(), 'focus');
    await fireEvent.changeText(fromField(), 'Union');
    await wait(300);
    await waitFor(() => expect(screen.getByText('Union Station')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Union Station' }));
    expect(fromField()).toHaveProp('value', 'Union Station');
    expect(router.navigate).not.toHaveBeenCalled();

    // Nothing focused and From is set, so the saved place fills To.
    await fireEvent.press(screen.getByRole('button', { name: 'Work' }));

    expect(useJourney.getState().request).toEqual({
      origin: {
        kind: OriginKind.Place,
        label: 'Union Station',
        detail: '225 S Canal St',
        lat: unionStation.lat,
        lng: unionStation.lng,
      },
      destination: work,
      commuteId: null,
    });
    expect(router.navigate).toHaveBeenCalledWith('/results');
  });

  test('a saved place fills From first when nothing is focused', async () => {
    await renderPlan();

    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    expect(fromField()).toHaveProp('value', 'Home');
    expect(toField()).toHaveProp('value', '');
  });

  test('a saved place fills the focused field', async () => {
    await renderPlan();

    await fireEvent(toField(), 'focus');
    await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
    expect(toField()).toHaveProp('value', 'Work');
    expect(fromField()).toHaveProp('value', '');
  });

  test('Cancel closes', async () => {
    await renderPlan();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('Add commute', () => {
  test('saves a named commute between two places', async () => {
    await renderPlan('commute');

    expect(screen.getByText('Add commute')).toBeOnTheScreen();
    expect(screen.getByText('Saved places')).toBeOnTheScreen();
    expect(screen.queryByText('Location is off.')).toBeNull();
    expect(screen.getByLabelText('Commute name')).toHaveProp('placeholder', 'Home → Work');
    expect(screen.getByRole('button', { name: 'Save commute' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByRole('button', { name: 'Save commute' })).toBeDisabled();
    expect(router.navigate).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Work → Home');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const saved = useCommutesStore.getState().commutes;
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({
      name: 'Work → Home',
      origin: work,
      destination: home,
    });
    expect(router.back).toHaveBeenCalledTimes(1);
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

    await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Another');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    expect(screen.getByText('You can save up to 10 commutes.')).toBeOnTheScreen();
    expect(useCommutesStore.getState().commutes).toHaveLength(MAX_COMMUTES);
    expect(router.back).not.toHaveBeenCalled();
  });
});
