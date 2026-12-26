import AsyncStorage from '@react-native-async-storage/async-storage';
import { StationMode } from '@chidock/shared/mobile';
import {
  ACTIVE_TRIP_KEY,
  clearActiveTrip,
  loadActiveTrip,
  saveActiveTrip,
} from '@/services/storage/activeTripStorage';
import { CheckStatus, NoticeKind, TripPhase, type ActiveTrip } from '@/types/trip/tripTypes';
import { startTrip } from '@/utils/trip/tripMachine';
import { dropoffStation, homeToWorkCommute, okTrip } from '@/test/fixtures/trip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const T0 = Date.parse('2026-11-26T14:32:00Z');
const HOUR = 3_600_000;

function trip(overrides: Partial<ActiveTrip> = {}): ActiveTrip {
  const started = startTrip(
    { trip: okTrip(), minBikes: 2, minDocks: 2, plannedAt: new Date(T0) },
    homeToWorkCommute(),
    T0,
  );
  return { ...started!.trip, ...overrides };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('a saved trip loads back unchanged, including a pending proposal', async () => {
  const saved = trip({
    phase: TripPhase.Ride,
    checks: { pickup: null, dropoff: { status: CheckStatus.Low, checkedAt: T0 + 60_000 } },
    notice: {
      kind: NoticeKind.ReplacementProposed,
      mode: StationMode.Dropoff,
      replacement: {
        station: dropoffStation({ id: 'd2', meetsThreshold: true, distanceMeters: 120 }),
        legs: [okTrip().legs[1]!, okTrip().legs[2]!],
        extraWalkSeconds: 400,
      },
    },
  });

  await saveActiveTrip(saved);

  expect(JSON.parse((await AsyncStorage.getItem('chidock.activeTrip.v1'))!)).toEqual(saved);
  await expect(loadActiveTrip(T0 + HOUR)).resolves.toEqual(saved);
});

test('nothing saved loads as null', async () => {
  await expect(loadActiveTrip(T0)).resolves.toBeNull();
});

test.each([
  ['bad JSON', '{'],
  ['data that fails the schema', JSON.stringify({ version: 1, phase: 'flying' })],
])('%s loads as null and is deleted', async (_name, raw) => {
  await AsyncStorage.setItem(ACTIVE_TRIP_KEY, raw);

  await expect(loadActiveTrip(T0)).resolves.toBeNull();
  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull();
});

test('a trip started 3 hours ago or more is dropped', async () => {
  await saveActiveTrip(trip());
  await expect(loadActiveTrip(T0 + 3 * HOUR - 1)).resolves.not.toBeNull();

  await expect(loadActiveTrip(T0 + 3 * HOUR)).resolves.toBeNull();
  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull();
});

test('an arrived trip is dropped', async () => {
  await saveActiveTrip(trip({ phase: TripPhase.Arrived, arrivedAt: T0 + 900_000 }));
  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).not.toBeNull();

  await expect(loadActiveTrip(T0 + 1_000_000)).resolves.toBeNull();
  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull();
});

test('clearing deletes the saved trip', async () => {
  await saveActiveTrip(trip());
  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).not.toBeNull();

  await clearActiveTrip();

  expect(await AsyncStorage.getItem(ACTIVE_TRIP_KEY)).toBeNull();
});

test('a failed write is ignored', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));

  await expect(saveActiveTrip(trip())).resolves.toBeUndefined();
});

test('a resumed trip keeps its Place IDs so it can still be saved as a commute', async () => {
  const saved = trip();
  saved.request = {
    ...saved.request,
    origin: { ...saved.request.origin, applePlaceId: 'start' },
    destination: { ...saved.request.destination, applePlaceId: 'end' },
  };
  await saveActiveTrip(saved);

  const request = (await loadActiveTrip(T0 + HOUR))?.request;
  expect(request?.origin.applePlaceId).toBe('start');
  expect(request?.destination.applePlaceId).toBe('end');
});
