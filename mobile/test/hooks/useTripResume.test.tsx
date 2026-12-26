import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useTripResume } from '@/hooks/useTripResume';
import { api } from '@/services/api/client';
import { saveActiveTrip } from '@/services/storage/activeTripStorage';
import { useJourney } from '@/stores/journeyStore';
import { useTripStore } from '@/stores/tripStore';
import { HandoffTarget, RentalReturn, TripPhase } from '@/types/trip/tripTypes';
import { activeTrip } from '@/test/fixtures/activeTrip';
import { pickupStation, homeToWorkCommute, SNAPSHOT } from '@/test/fixtures/trip';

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
    .mockResolvedValue({ station: pickupStation({ meetsThreshold: true }), snapshot: SNAPSHOT });
});

afterEach(() => jest.restoreAllMocks());

test('restores the journey and asks about a pending rental before advancing', async () => {
  const saved = activeTrip(
    { pendingHandoff: HandoffTarget.Divvy, startedAt: Date.now() - 600_000 },
    homeToWorkCommute(),
  );
  await saveActiveTrip(saved);

  await renderHook(() => useTripResume());

  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/trip'));
  expect(useTripStore.getState().trip).toMatchObject({
    phase: TripPhase.WalkToPickup,
    pendingHandoff: null,
    rentalReturn: RentalReturn.Confirming,
  });
  expect(useJourney.getState().request).toEqual(homeToWorkCommute());
  expect(api.station).not.toHaveBeenCalled();
});

test.each([RentalReturn.Confirming, RentalReturn.Cancelled])(
  'resumes a %s rental at pickup',
  async (rentalReturn) => {
    await saveActiveTrip(activeTrip({ rentalReturn, startedAt: Date.now() }));
    await renderHook(() => useTripResume());
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/trip'));
    expect(useTripStore.getState().trip?.phase).toBe(TripPhase.WalkToPickup);
    expect(useTripStore.getState().trip?.rentalReturn).toBe(rentalReturn);
  },
);

test('with nothing saved the app stays home', async () => {
  await renderHook(() => useTripResume());
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(router.push).not.toHaveBeenCalled();
  expect(useTripStore.getState().trip).toBeNull();
});
