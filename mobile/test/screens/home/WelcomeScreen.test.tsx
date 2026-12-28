import { useLocationStore } from '@/stores/locationStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { shouldShowWelcome, useLaunchRouting } from '@/hooks/useLaunchRouting';
import { WelcomeScreen } from '@/screens/home/WelcomeScreen';
import { PRIVACY_POLICY_URL } from '@/services/supportService';
import { LocationBinder } from '@/test/helpers/LocationBinder';
import { LocationPermission } from '@/types/locationPermission';
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settingsStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

function bindLocation({ children }: { children: ReactNode }) {
  return (
    <>
      <LocationBinder />
      {children}
    </>
  );
}

const getPermission = jest.mocked(Location.getForegroundPermissionsAsync);
const requestPermission = jest.mocked(Location.requestForegroundPermissionsAsync);

function permissionResponse(status: string) {
  return { status } as Location.LocationPermissionResponse;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useLocationStore.setState(useLocationStore.getInitialState());
  useSettings.setState(DEFAULT_SETTINGS);
  await useSettings.persist.rehydrate();
});

describe('shouldShowWelcome', () => {
  test.each([
    [true, LocationPermission.Undetermined, false, true],
    [true, LocationPermission.Undetermined, true, false],
    [true, LocationPermission.Granted, false, false],
    [true, LocationPermission.Denied, false, false],
    [true, null, false, false],
    [false, LocationPermission.Undetermined, false, false],
  ])(
    'settings loaded %s, permission %s, seen %s → %s',
    (settingsLoaded, permission, welcomeSeen, expected) => {
      expect(shouldShowWelcome({ settingsLoaded, permission, welcomeSeen })).toBe(expected);
    },
  );
});

describe('useLaunchRouting', () => {
  test('opens the welcome once on first launch', async () => {
    getPermission.mockResolvedValue(permissionResponse('undetermined'));
    const { rerender } = await renderHook(() => useLaunchRouting(), { wrapper: bindLocation });

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/welcome'));
    await rerender({});
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  test('stays home once the welcome was seen', async () => {
    getPermission.mockResolvedValue(permissionResponse('undetermined'));
    useSettings.setState({ welcomeSeen: true });
    await renderHook(() => useLaunchRouting(), { wrapper: bindLocation });

    await waitFor(() => expect(getPermission).toHaveBeenCalled());
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('WelcomeScreen', () => {
  test('shows the first-launch copy', async () => {
    await render(<WelcomeScreen />);

    expect(screen.getByText('ChiDock')).toBeOnTheScreen();
    expect(
      screen.getByText('Your independent guide to bikes and open docks in Chicago.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('The nearest station with bikes')).toBeOnTheScreen();
    expect(
      screen.getByText(', skipping empty or offline ones', { exact: false }),
    ).toBeOnTheScreen();
    expect(screen.getByText('An open dock')).toBeOnTheScreen();
    expect(screen.getByText("near where you're going", { exact: false })).toBeOnTheScreen();
    expect(screen.getByText('One tap')).toBeOnTheScreen();
    expect(screen.getByText('for the commutes you save', { exact: false })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "ChiDock sends your location and searches to its server and Apple Maps to find stations and plan routes. Our server doesn't keep them.",
      ),
    ).toBeOnTheScreen();
  });

  test('links to the privacy policy before asking for location', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<WelcomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Privacy policy' }));

    expect(openURL).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
    expect(requestPermission).not.toHaveBeenCalled();
    openURL.mockRestore();
  });

  test('"Use my location" marks the welcome seen, asks iOS, and closes', async () => {
    requestPermission.mockResolvedValue(permissionResponse('granted'));
    await render(<WelcomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Use my location' }));

    expect(useSettings.getState().welcomeSeen).toBe(true);
    expect(requestPermission).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  test('"Enter a starting address instead" marks it seen and opens Plan a ride', async () => {
    await render(<WelcomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Enter a starting address instead' }));

    expect(useSettings.getState().welcomeSeen).toBe(true);
    expect(requestPermission).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/plan');
  });
});
