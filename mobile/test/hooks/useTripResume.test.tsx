import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';
import { StationMode } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { useTripResume } from '@/hooks/useTripResume';
import { api } from '@/services/api/client';
import { saveActiveTrip } from '@/services/storage/activeTripStorage';
import { useJourney } from '@/stores/journeyStore';
import { useTripStore } from '@/stores/tripStore';
import { HandoffTarget, RentalReturn, TripPhase } from '@/types/trip/tripTypes';
import { activeTrip } from '@/test/fixtures/activeTrip';
import { dropoffStation, homeToWorkCommute, SNAPSHOT } from '@/test/fixtures/trip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
}));

beforeEach(async () => {
  jest.clearAllMocks();
  useTripStore.getState().clear();
  useJourney.getState().clear();
  await AsyncStorage.clear();
  jest
    .spyOn(api, 'station')
    .mockResolvedValue({ station: dropoffStation({ meetsThreshold: true }), snapshot: SNAPSHOT });
});

afterEach(() => jest.restoreAllMocks());

test('reopens a saved trip, restores the journey, and catches up as a return from Divvy', async () => {
  const saved = activeTrip(
    { pendingHandoff: HandoffTarget.Divvy, startedAt: Date.now() - 600_000 },
    homeToWorkCommute(),
  );
  await saveActiveTrip(saved);

  await renderHook(() => useTripResume());

  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/trip'));
  expect(useTripStore.getState().trip).toMatchObject({
    phase: TripPhase.Ride,
    pendingHandoff: null,
    rentalReturn: RentalReturn.Cancellable,
  });
  expect(useJourney.getState().request).toEqual(homeToWorkCommute());
  await waitFor(() =>
    expect(api.station).toHaveBeenCalledWith('dropoff-1', { mode: StationMode.Dropoff, min: 2 }),
  );
});

test('a cancelled unlock stays at the pickup after a relaunch', async () => {
  await saveActiveTrip(
    activeTrip({ rentalReturn: RentalReturn.Cancelled, startedAt: Date.now() - 600_000 }),
  );

  await renderHook(() => useTripResume());

  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/trip'));
  expect(useTripStore.getState().trip).toMatchObject({
    phase: TripPhase.WalkToPickup,
    rentalReturn: RentalReturn.Cancelled,
  });
});

test('with nothing saved the app stays home', async () => {
  await renderHook(() => useTripResume());
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(router.push).not.toHaveBeenCalled();
  expect(useTripStore.getState().trip).toBeNull();
});
