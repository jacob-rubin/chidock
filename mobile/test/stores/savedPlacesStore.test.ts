import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createSavedPlacesStore,
  SAVED_PLACES_KEY,
  SavedPlaceStoreError,
  type SavedPlaceResult,
} from '@/stores/savedPlacesStore';
import type { SavedPlace } from '@/types/savedPlace';
import { SavedPlaceNameError, type SavedDestination } from '@/types/savedPlaceTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// jest-expo's native mock returns undefined from randomUUID.
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const OFFICE: SavedPlace = {
  label: '433 W Van Buren St',
  detail: 'West Loop',
  lat: 41.8766,
  lng: -87.6388,
};
const NAVY_PIER: SavedPlace = {
  label: 'Navy Pier',
  detail: 'Streeterville',
  lat: 41.8917,
  lng: -87.6086,
};

function placeAt(index: number): SavedPlace {
  return {
    label: `Place ${index}`,
    detail: 'Chicago',
    lat: 41.88 + index * 0.01,
    lng: -87.63,
  };
}

function clock(start = Date.parse('2026-12-31T12:00:00.000Z')) {
  let t = start;
  return () => new Date((t += 1000));
}

async function loadStore(now = clock()) {
  const store = createSavedPlacesStore({ now });
  await store.persist.rehydrate();
  return store;
}

function added(result: SavedPlaceResult): SavedDestination {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error}`);
  }
  return result.savedPlace;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('starts empty', async () => {
  const store = await loadStore();
  expect(store.getState().savedPlaces).toEqual([]);
});

test('adds a saved place using its label as the initial name, with an ID and clock time', async () => {
  const store = await loadStore();

  const saved = added(store.getState().addSavedPlace(OFFICE));

  expect(saved).toEqual({
    id: expect.any(String),
    name: '433 W Van Buren St',
    place: OFFICE,
    createdAt: '2026-12-31T12:00:01.000Z',
  });
  expect(saved.id.length).toBeGreaterThan(0);
  expect(store.getState().savedPlaces).toEqual([saved]);
});

test('rejects duplicates within 30 meters even after renaming', async () => {
  const store = await loadStore();
  const saved = added(store.getState().addSavedPlace(OFFICE));
  added(store.getState().renameSavedPlace(saved.id, 'Work'));

  const result = store.getState().addSavedPlace({
    label: 'Old Post Office',
    detail: 'West Loop',
    lat: OFFICE.lat + 0.0001,
    lng: OFFICE.lng,
  });

  expect(result).toEqual({ ok: false, error: SavedPlaceStoreError.Duplicate });
  expect(store.getState().savedPlaces).toHaveLength(1);
});

test('keeps saved places in creation order with distinct IDs, and refuses an 11th', async () => {
  const store = await loadStore();

  for (let i = 0; i < 10; i += 1) {
    added(store.getState().addSavedPlace(placeAt(i)));
  }
  const result = store.getState().addSavedPlace(placeAt(10));

  expect(result).toEqual({ ok: false, error: SavedPlaceStoreError.Limit });
  const { savedPlaces } = store.getState();
  expect(savedPlaces.map((p) => p.name)).toEqual(
    Array.from({ length: 10 }, (_, i) => `Place ${i}`),
  );
  expect(new Set(savedPlaces.map((p) => p.id)).size).toBe(10);
});

describe('renameSavedPlace', () => {
  test.each(['Work', 'Home', 'Climbing Gym'])('changes only the name to %s', async (name) => {
    const store = await loadStore();
    const original = added(store.getState().addSavedPlace(OFFICE));

    const renamed = added(store.getState().renameSavedPlace(original.id, ` ${name} `));

    expect(renamed).toEqual({ ...original, name });
    expect(store.getState().savedPlaces).toEqual([renamed]);
  });

  test('rejects invalid names and unknown IDs', async () => {
    const store = await loadStore();
    const saved = added(store.getState().addSavedPlace(OFFICE));

    expect(store.getState().renameSavedPlace(saved.id, '   ')).toEqual({
      ok: false,
      error: SavedPlaceNameError.Empty,
    });
    expect(store.getState().renameSavedPlace(saved.id, 'a'.repeat(41))).toEqual({
      ok: false,
      error: SavedPlaceNameError.TooLong,
    });
    expect(store.getState().renameSavedPlace('missing', 'Work')).toEqual({
      ok: false,
      error: SavedPlaceStoreError.NotFound,
    });
    expect(store.getState().savedPlaces).toEqual([saved]);
  });
});

test('deletes a saved place by ID', async () => {
  const store = await loadStore();
  const first = added(store.getState().addSavedPlace(OFFICE));
  const second = added(store.getState().addSavedPlace(NAVY_PIER));

  store.getState().deleteSavedPlace(first.id);

  expect(store.getState().savedPlaces).toEqual([second]);
});

test('persists saved places on chidock.savedPlaces.v1 so a rebuilt store reads them back', async () => {
  const first = await loadStore();
  const saved = added(first.getState().addSavedPlace(OFFICE));

  const stored = JSON.parse((await AsyncStorage.getItem(SAVED_PLACES_KEY)) ?? 'null');
  expect(stored).toEqual({ version: 1, state: { savedPlaces: [saved] } });

  const second = await loadStore();
  expect(second.getState().savedPlaces).toEqual([saved]);
});

test.each([
  ['unparseable JSON', '{not json'],
  [
    'an invalid saved place',
    JSON.stringify({
      version: 1,
      state: { savedPlaces: [{ id: 'a', name: '', place: null, createdAt: 'x' }] },
    }),
  ],
])('starts empty when storage holds %s', async (_name, raw) => {
  await AsyncStorage.setItem(SAVED_PLACES_KEY, raw);

  const store = await loadStore();
  expect(store.getState().savedPlaces).toEqual([]);
});
