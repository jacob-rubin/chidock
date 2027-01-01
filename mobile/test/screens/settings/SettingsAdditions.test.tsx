import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import SettingsScreen from '@/app/settings';
import { api } from '@/services/api/client';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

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
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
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
