import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import SettingsScreen from '@/app/settings';
import { api } from '@/services/api/client';
import { MAX_COMMUTES } from '@/constants';
import { useCommutesStore } from '@/stores/commutesStore';
import { SavedPlaceKind } from '@/types/savedPlace';
import type { Commute } from '@/types/commuteTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useIsFocused: () => true,
}));

const commute: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { kind: SavedPlaceKind.PlaceId, id: 'I-HOME' },
  destination: { kind: SavedPlaceKind.PlaceId, id: 'I-WORK' },
  createdAt: '2026-11-27T12:00:00.000Z',
};

let nearbyStations: jest.SpiedFunction<typeof api.nearbyStations>;
let client: QueryClient;

function renderSettings() {
  return render(
    <QueryClientProvider client={client}>
      <SettingsScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  nearbyStations = jest
    .spyOn(api, 'nearbyStations')
    .mockImplementation(() => new Promise(() => undefined));
  useCommutesStore.setState({ commutes: [commute] });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

test('"Add commute" opens the commute planner', async () => {
  await renderSettings();

  await fireEvent.press(screen.getByRole('button', { name: 'Add commute' }));
  // Settings sits above the map, so it has to close before Plan can show on it.
  expect(router.dismissTo).toHaveBeenCalledWith({
    pathname: '/plan',
    params: { purpose: 'commute' },
  });
});

test('"Add commute" is disabled at the limit', async () => {
  useCommutesStore.setState({
    commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => ({ ...commute, id: `c${i}` })),
  });
  await renderSettings();

  const add = screen.getByRole('button', { name: 'Add commute' });
  expect(add).toBeDisabled();
  await fireEvent.press(add);
  expect(router.dismissTo).not.toHaveBeenCalled();
});

test('"Station data" shows the refresh cadence and the data age', async () => {
  nearbyStations.mockResolvedValue({
    stations: [],
    snapshot: { fetchedAt: '2026-11-27T12:00:00Z', ageSeconds: 43, stale: false },
  });
  await renderSettings();

  expect(screen.getByText('Station data')).toBeOnTheScreen();
  expect(screen.getByText('Refreshed every minute')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByText('40 s ago')).toBeOnTheScreen());
});

test('"Station data" shows a dash before anything has loaded', async () => {
  await renderSettings();

  expect(screen.getByText('—')).toBeOnTheScreen();
});
