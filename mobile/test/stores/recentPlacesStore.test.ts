import AsyncStorage from '@react-native-async-storage/async-storage';
import { createRecentPlacesStore, RECENT_PLACES_KEY } from '@/stores/recentPlacesStore';
import type { SavedPlace } from '@/types/savedPlace';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

function place(label: string, at = LOOP, detail: string | null = null): SavedPlace {
  return { label, detail, ...at };
}

async function loadStore() {
  const store = createRecentPlacesStore();
  await store.persist.rehydrate();
  return store;
}

const labels = (store: Awaited<ReturnType<typeof loadStore>>) =>
  store.getState().places.map(({ label }) => label);

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('puts the newest place first and keeps five', async () => {
  const store = await loadStore();

  for (const label of ['A', 'B', 'C', 'D', 'E', 'F']) {
    store.getState().addRecentPlace(place(label));
  }

  expect(labels(store)).toEqual(['F', 'E', 'D', 'C', 'B']);
});

test('moves a repeated place to the top with its latest details', async () => {
  const store = await loadStore();
  store.getState().addRecentPlace(place('Pier'));
  store.getState().addRecentPlace(place('Station'));

  store.getState().addRecentPlace(place('pier', { ...LOOP, lat: LOOP.lat + 0.0002 }, 'Dock 1'));

  expect(labels(store)).toEqual(['pier', 'Station']);
  expect(store.getState().places[0]?.detail).toBe('Dock 1');
});

test('keeps places that share a name but are far apart', async () => {
  const store = await loadStore();
  store.getState().addRecentPlace(place('Cafe', LOOP));
  store.getState().addRecentPlace(place('Cafe', NAVY_PIER));

  expect(store.getState().places).toEqual([place('Cafe', NAVY_PIER), place('Cafe', LOOP)]);
});

test('skips a place without a name, which could not be read back', async () => {
  const store = await loadStore();
  store.getState().addRecentPlace(place('Station'));
  store.getState().addRecentPlace(place(''));

  expect(labels(store)).toEqual(['Station']);
});

test('deletes only the chosen place', async () => {
  const store = await loadStore();
  store.getState().addRecentPlace(place('Cafe', LOOP));
  store.getState().addRecentPlace(place('Cafe', NAVY_PIER));

  store.getState().deleteRecentPlace(place('Cafe', LOOP));

  expect(store.getState().places).toEqual([place('Cafe', NAVY_PIER)]);
});

test('reads additions and deletions back after a restart', async () => {
  const first = await loadStore();
  first.getState().addRecentPlace(place('Station'));
  first.getState().addRecentPlace(place('Pier', NAVY_PIER));
  first.getState().deleteRecentPlace(place('Station'));

  expect(JSON.parse((await AsyncStorage.getItem(RECENT_PLACES_KEY)) ?? 'null')).toEqual({
    version: 1,
    state: { places: [place('Pier', NAVY_PIER)] },
  });
  expect((await loadStore()).getState().places).toEqual([place('Pier', NAVY_PIER)]);
});

test('starts empty when the stored data is invalid', async () => {
  await AsyncStorage.setItem(
    RECENT_PLACES_KEY,
    JSON.stringify({ version: 1, state: { places: [{ label: 'Station' }] } }),
  );

  expect((await loadStore()).getState().places).toEqual([]);
});

test('reads legacy and identified recent places together after restarting', async () => {
  const first = await loadStore();
  const legacy = place('Station');
  const identified = { ...place('Pier', NAVY_PIER), applePlaceId: 'opaque' };
  first.getState().addRecentPlace(legacy);
  first.getState().addRecentPlace(identified);
  expect((await loadStore()).getState().places).toEqual([identified, legacy]);
});
