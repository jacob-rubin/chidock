import AsyncStorage from '@react-native-async-storage/async-storage';
import { createRecentPlacesStore, RECENT_PLACES_KEY } from '@/stores/recentPlacesStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const pier = {
  id: 'I-PIER',
  label: 'Navy Pier',
  detail: '600 E Grand Ave',
  lat: 41.8917,
  lng: -87.6086,
};

async function loadStore() {
  const store = createRecentPlacesStore();
  await store.persist.rehydrate();
  return store;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('puts the newest place first and keeps five', async () => {
  const store = await loadStore();
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F']) {
    store.getState().addRecentPlace({ ...pier, id });
  }
  expect(store.getState().ids).toEqual(['F', 'E', 'D', 'C', 'B']);
});

test('moves a repeated place to the top', async () => {
  const store = await loadStore();
  for (const id of ['A', 'B', 'A']) {
    store.getState().addRecentPlace({ ...pier, id });
  }
  expect(store.getState().ids).toEqual(['A', 'B']);
});

test('skips a place that Apple gives no ID', async () => {
  const store = await loadStore();
  const { id: _id, ...withoutId } = pier;
  store.getState().addRecentPlace(withoutId);
  expect(store.getState().ids).toEqual([]);
});

test('saves only Place IDs, never Apple names, addresses or coordinates', async () => {
  const first = await loadStore();
  first.getState().addRecentPlace({ ...pier, id: 'I-GONE' });
  first.getState().addRecentPlace(pier);
  first.getState().deleteRecentPlace('I-GONE');

  expect(JSON.parse((await AsyncStorage.getItem(RECENT_PLACES_KEY)) ?? 'null')).toEqual({
    version: 1,
    state: { ids: ['I-PIER'] },
  });
  expect((await loadStore()).getState().ids).toEqual(['I-PIER']);
});

test('starts empty when the stored data is invalid', async () => {
  await AsyncStorage.setItem(
    RECENT_PLACES_KEY,
    JSON.stringify({ version: 1, state: { ids: [{ label: 'Station' }] } }),
  );
  expect((await loadStore()).getState().ids).toEqual([]);
});
