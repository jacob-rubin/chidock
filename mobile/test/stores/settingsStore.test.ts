import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSettingsStore, DEFAULT_SETTINGS, SETTINGS_KEY } from '@/stores/settingsStore';
import { DistanceUnit } from '@/types/distanceUnit';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

async function loadStore() {
  const store = createSettingsStore();
  await store.persist.rehydrate();
  return store;
}

function data(store: Awaited<ReturnType<typeof loadStore>>) {
  const { minBikes, minDocks, welcomeSeen, distanceUnit } = store.getState();
  return { minBikes, minDocks, welcomeSeen, distanceUnit };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('starts with both minimums at 2, welcome unseen, and imperial units', async () => {
  const store = await loadStore();

  expect(data(store)).toEqual({
    minBikes: 2,
    minDocks: 2,
    welcomeSeen: false,
    distanceUnit: DistanceUnit.Imperial,
  });
  expect(DEFAULT_SETTINGS).toEqual({
    minBikes: 2,
    minDocks: 2,
    welcomeSeen: false,
    distanceUnit: DistanceUnit.Imperial,
  });
});

test('clamps and rounds minimums to 1 through 20', async () => {
  const store = await loadStore();

  store.getState().setMinBikes(0);
  store.getState().setMinDocks(25);
  expect(data(store)).toMatchObject({ minBikes: 1, minDocks: 20 });

  store.getState().setMinBikes(3.4);
  store.getState().setMinDocks(Number.NaN);
  expect(data(store)).toMatchObject({ minBikes: 3, minDocks: 20 });
});

test('persists values so a rebuilt store reads them back', async () => {
  const first = await loadStore();
  first.getState().setMinBikes(3);
  first.getState().setMinDocks(1);
  first.getState().markWelcomeSeen();
  first.getState().setDistanceUnit(DistanceUnit.Metric);

  const stored = JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? 'null');
  expect(stored).toEqual({
    version: 1,
    state: { minBikes: 3, minDocks: 1, welcomeSeen: true, distanceUnit: 'metric' },
  });

  const second = await loadStore();
  expect(data(second)).toEqual({
    minBikes: 3,
    minDocks: 1,
    welcomeSeen: true,
    distanceUnit: DistanceUnit.Metric,
  });
});

test('upgrades persisted v1 settings without distanceUnit to imperial without losing fields', async () => {
  await AsyncStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ version: 1, state: { minBikes: 4, minDocks: 5, welcomeSeen: true } }),
  );

  const store = await loadStore();
  expect(data(store)).toEqual({
    minBikes: 4,
    minDocks: 5,
    welcomeSeen: true,
    distanceUnit: DistanceUnit.Imperial,
  });
});

test.each([
  ['unparseable JSON', '{not json'],
  [
    'out-of-range values',
    JSON.stringify({ version: 1, state: { minBikes: 25, minDocks: 0, welcomeSeen: true } }),
  ],
  ['a missing version', JSON.stringify({ state: { minBikes: 3, minDocks: 3, welcomeSeen: true } })],
  ['the wrong shape', JSON.stringify({ version: 1, state: 'hello' })],
])('falls back to defaults when storage holds %s', async (_name, raw) => {
  await AsyncStorage.setItem(SETTINGS_KEY, raw);

  const store = await loadStore();
  expect(data(store)).toEqual(DEFAULT_SETTINGS);
});

test('falls back to defaults when storage cannot be read', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('disk'));

  const store = await loadStore();
  expect(data(store)).toEqual(DEFAULT_SETTINGS);
});
