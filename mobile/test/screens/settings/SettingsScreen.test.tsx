import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import SettingsScreen from '@/app/settings';
import { api } from '@/services/api/client';
import { PRIVACY_POLICY_URL, SUPPORT_URL } from '@/services/supportService';
import { useSavedPlacesStore } from '@/stores/savedPlacesStore';
import { DEFAULT_SETTINGS, SETTINGS_KEY, useSettings } from '@/stores/settingsStore';
import { DistanceUnit } from '@/types/distanceUnit';
import type { SavedDestination } from '@/types/savedPlaceTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

const savedWork: SavedDestination = {
  id: 'sp-1',
  name: 'Work',
  place: { label: '433 W Van Buren St', detail: 'River North', ...NAVY_PIER },
  createdAt: '2026-12-31T12:00:00.000Z',
};

let client: QueryClient;

function renderSettings() {
  return render(
    <QueryClientProvider client={client}>
      <SettingsScreen />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  jest.spyOn(api, 'nearbyStations').mockImplementation(() => new Promise(() => undefined));
  await AsyncStorage.clear();
  useSettings.setState(DEFAULT_SETTINGS);
  useSavedPlacesStore.setState({ savedPlaces: [] });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

test('Done is solid on the glass sheet', async () => {
  await renderSettings();

  expect(screen.getByRole('button', { name: 'Done' }).props.buttonStyle).toBe('borderedProminent');
});

test('shows the title, both minimums, and the design copy', async () => {
  useSettings.setState({ minBikes: 4, minDocks: 7 });
  await renderSettings();

  expect(screen.getByText('Settings')).toBeOnTheScreen();
  expect(screen.getByText('Station selection')).toBeOnTheScreen();
  expect(screen.getByText('Minimum bikes at pickup')).toBeOnTheScreen();
  expect(screen.getByText('Minimum open docks at dropoff')).toBeOnTheScreen();
  expect(screen.getByText('4')).toBeOnTheScreen();
  expect(screen.getByText('7')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Increase minimum bikes' })).toHaveAccessibilityValue({
    text: '4',
  });
  expect(screen.getByRole('button', { name: 'Decrease minimum docks' })).toHaveAccessibilityValue({
    text: '7',
  });
  expect(
    screen.getByText(
      "Counts classic bikes and e-bikes. Stations that aren't renting or returning, or haven't reported in 60 minutes, are always skipped.",
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('Saved places')).toBeOnTheScreen();
  expect(screen.getByText('Saved on this iPhone only.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Add commute' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add saved place' })).toBeNull();
});

test('"+" raises minimum bikes to 3 and persists it', async () => {
  await renderSettings();

  await fireEvent.press(screen.getByRole('button', { name: 'Increase minimum bikes' }));

  expect(useSettings.getState().minBikes).toBe(3);
  expect(screen.getByRole('button', { name: 'Increase minimum bikes' })).toHaveAccessibilityValue({
    text: '3',
  });
  const stored = JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? 'null');
  expect(stored.state.minBikes).toBe(3);
});

test('"−" lowers minimum docks and is disabled at 1', async () => {
  await renderSettings();
  const decrease = screen.getByRole('button', { name: 'Decrease minimum docks' });

  expect(decrease).toBeEnabled();
  await fireEvent.press(decrease);
  expect(useSettings.getState().minDocks).toBe(1);
  expect(screen.getByRole('button', { name: 'Decrease minimum docks' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Decrease minimum docks' }));
  expect(useSettings.getState().minDocks).toBe(1);
});

test('"+" is disabled at 20', async () => {
  useSettings.setState({ minBikes: 20 });
  await renderSettings();

  expect(screen.getByRole('button', { name: 'Increase minimum bikes' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Decrease minimum bikes' })).toBeEnabled();
});

test('lists saved places with their subtitle and opens one on press', async () => {
  useSavedPlacesStore.setState({ savedPlaces: [savedWork] });
  await renderSettings();

  expect(screen.getByTestId('symbol-mappin.and.ellipse')).toBeOnTheScreen();
  expect(screen.getByText('Work')).toBeOnTheScreen();
  expect(screen.getByText('433 W Van Buren St · River North')).toBeOnTheScreen();
  expect(
    screen.queryByText(
      'No saved places yet. Star a destination on Results or Route to save it here.',
    ),
  ).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/saved-place/[id]',
    params: { id: 'sp-1' },
  });
});

test('shows a star hint when there are no saved places', async () => {
  await renderSettings();

  expect(
    screen.getByText(
      'No saved places yet. Star a destination on Results or Route to save it here.',
    ),
  ).toBeOnTheScreen();
});

test('toggles distance units between Miles and Kilometers and persists it', async () => {
  await renderSettings();

  expect(screen.getByText('Units')).toBeOnTheScreen();
  const miles = screen.getByRole('radio', { name: 'Miles' });
  const kilometers = screen.getByRole('radio', { name: 'Kilometers' });
  expect(miles.props.accessibilityState).toMatchObject({ checked: true });
  expect(kilometers.props.accessibilityState).toMatchObject({ checked: false });

  await fireEvent.press(kilometers);
  expect(useSettings.getState().distanceUnit).toBe(DistanceUnit.Metric);
  expect(screen.getByRole('radio', { name: 'Kilometers' }).props.accessibilityState).toMatchObject({
    checked: true,
  });
  const stored = JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? 'null');
  expect(stored.state.distanceUnit).toBe('metric');

  await fireEvent.press(screen.getByRole('radio', { name: 'Miles' }));
  expect(useSettings.getState().distanceUnit).toBe(DistanceUnit.Imperial);
});

test('privacy and support work when the API fails', async () => {
  jest.spyOn(api, 'nearbyStations').mockRejectedValue(new Error('offline'));
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderSettings();

  expect(screen.getByText('Privacy and support')).toBeOnTheScreen();
  expect(screen.getByTestId('symbol-hand.raised')).toBeOnTheScreen();
  expect(screen.getByTestId('symbol-questionmark.circle')).toBeOnTheScreen();
  expect(
    screen.getByText(
      "ChiDock sends your location and searches to its server and Apple Maps to find stations and plan routes. Our server doesn't keep them. Questions? Email jacob.rubin18@gmail.com.",
    ),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Privacy policy' }));
  expect(openURL).toHaveBeenLastCalledWith(PRIVACY_POLICY_URL);
  await fireEvent.press(screen.getByRole('button', { name: 'Get support' }));
  expect(openURL).toHaveBeenLastCalledWith(SUPPORT_URL);
});

test('Done closes the sheet', async () => {
  await renderSettings();

  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('shows the navigation notice offline in Settings', async () => {
  jest.spyOn(api, 'nearbyStations').mockRejectedValue(new Error('offline'));
  await renderSettings();

  expect(screen.getByText('Navigation notice')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'YOUR USE OF THIS REAL TIME ROUTE GUIDANCE APPLICATION IS AT YOUR SOLE RISK. LOCATION DATA MAY NOT BE ACCURATE.',
    ),
  ).toBeOnTheScreen();
});
