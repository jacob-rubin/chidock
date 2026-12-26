import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ArrivalScreen } from '@/screens/trip/ArrivalScreen';
import { ACTIVE_TRIP_KEY, saveActiveTrip } from '@/services/storage/activeTripStorage';
import { useCommutesStore } from '@/stores/commutesStore';
import { useJourney } from '@/stores/journeyStore';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { useTripStore } from '@/stores/tripStore';
import { CameraKind, MarkerKind, RouteState } from '@/types/mapTypes';
import { TripPhase } from '@/types/trip/tripTypes';
import { activeTrip, TRIP_STARTED_AT } from '@/test/fixtures/activeTrip';
import { homeToWorkCommute } from '@/test/fixtures/trip';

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

const arrived = (request = undefined as Parameters<typeof activeTrip>[1]) =>
  activeTrip({ phase: TripPhase.Arrived, arrivedAt: TRIP_STARTED_AT + 15 * 60_000 }, request);

async function showArrival(trip = arrived()) {
  useTripStore.getState().begin(trip);
  useJourney.getState().setRequest(trip.request);
  await saveActiveTrip(trip);
  return render(
    <QueryClientProvider client={client}>
      <ArrivalScreen />
    </QueryClientProvider>,
  );
}

const client = new QueryClient();

beforeEach(async () => {
  jest.clearAllMocks();
  useTripStore.getState().clear();
  useJourney.getState().clear();
  useMapScene.setState(EMPTY_SCENE);
  useCommutesStore.setState({ commutes: [] });
  await AsyncStorage.clear();
});

test('shows the time, distance, and arrival with the save form', async () => {
  await showArrival();

  expect(screen.getByText("You've arrived")).toBeOnTheScreen();
  expect(screen.getByText(/^15 min · 1\.7 mi · arrived \d{1,2}:\d{2}/)).toBeOnTheScreen();
  expect(screen.getByText('Save this trip as a commute')).toBeOnTheScreen();
});

test('the map shows the finished route ending at the destination', async () => {
  await showArrival();

  const { routes, markers, camera } = useMapScene.getState();
  expect(routes.map(({ state }) => state)).toEqual([
    RouteState.Completed,
    RouteState.Completed,
    RouteState.Completed,
  ]);
  expect(markers.map(({ kind }) => kind)).toEqual([MarkerKind.Destination]);
  expect(camera?.kind).toBe(CameraKind.Fit);
});

test('saving the commute ends the trip and goes home', async () => {
  await showArrival();

  await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
  await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

  expect(useCommutesStore.getState().commutes.map(({ name }) => name)).toEqual(['Home → Work']);
  expect(useTripStore.getState().trip).toBeNull();
  expect(router.dismissTo).toHaveBeenCalledWith('/');
  await waitFor(async () => expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull());
});

test('"Not now" ends the trip without saving', async () => {
  await showArrival();

  await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

  expect(useCommutesStore.getState().commutes).toEqual([]);
  expect(useTripStore.getState().trip).toBeNull();
  expect(router.dismissTo).toHaveBeenCalledWith('/');
});

test('a trip that is already a commute offers Done', async () => {
  await showArrival(arrived(homeToWorkCommute()));

  expect(screen.queryByText('Save this trip as a commute')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

  expect(useTripStore.getState().trip).toBeNull();
});

test('without an arrived trip it returns home', async () => {
  await render(
    <QueryClientProvider client={client}>
      <ArrivalScreen />
    </QueryClientProvider>,
  );
  expect(mockRedirect).toHaveBeenCalledWith('/');

  mockRedirect.mockClear();
  await act(async () => useTripStore.getState().begin(activeTrip()));
  expect(mockRedirect).toHaveBeenCalledWith('/');
});
