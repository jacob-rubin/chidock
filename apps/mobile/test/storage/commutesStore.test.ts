import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommuteNameError } from '../../src/storage/commuteRules';
import {
  COMMUTES_KEY,
  createCommutesStore,
  CommuteStoreError,
  type CommuteResult,
} from '../../src/storage/commutesStore';
import type { Commute, NewCommute } from '../../src/storage/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// jest-expo's native mock returns undefined from randomUUID.
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

const homeToWork: NewCommute = {
  name: '  Home → Work ',
  origin: { placeName: 'Union Station', detail: 'West Loop', ...LOOP },
  destination: { placeName: 'Navy Pier', detail: 'Streeterville', ...NAVY_PIER },
};

function clock(start = Date.parse('2026-11-27T12:00:00.000Z')) {
  let t = start;
  return () => new Date((t += 1000));
}

async function loadStore(now = clock()) {
  const store = createCommutesStore({ now });
  await store.persist.rehydrate();
  return store;
}

function added(result: CommuteResult): Commute {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error}`);
  }
  return result.commute;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('starts empty', async () => {
  const store = await loadStore();
  expect(store.getState().commutes).toEqual([]);
});

test('adds a commute with a trimmed name, labeled ends, an ID, and the clock time', async () => {
  const store = await loadStore();

  const commute = added(store.getState().addCommute(homeToWork));

  expect(commute).toEqual({
    id: expect.any(String),
    name: 'Home → Work',
    origin: { label: 'Home', detail: 'West Loop', ...LOOP },
    destination: { label: 'Work', detail: 'Streeterville', ...NAVY_PIER },
    createdAt: '2026-11-27T12:00:01.000Z',
  });
  expect(commute.id.length).toBeGreaterThan(0);
  expect(store.getState().commutes).toEqual([commute]);
});

test('labels ends from place names when the name has no arrow', async () => {
  const store = await loadStore();

  const commute = added(
    store.getState().addCommute({
      name: 'Morning ride',
      origin: { placeName: null, detail: null, ...LOOP },
      destination: { placeName: 'Navy Pier', detail: null, ...NAVY_PIER },
    }),
  );

  expect(commute.origin.label).toBe('Start');
  expect(commute.destination.label).toBe('Navy Pier');
});

test('rejects invalid names without saving', async () => {
  const store = await loadStore();

  expect(store.getState().addCommute({ ...homeToWork, name: '  ' })).toEqual({
    ok: false,
    error: CommuteNameError.Empty,
  });
  expect(store.getState().addCommute({ ...homeToWork, name: 'a'.repeat(41) })).toEqual({
    ok: false,
    error: CommuteNameError.TooLong,
  });
  expect(store.getState().commutes).toEqual([]);
});

test('keeps commutes in creation order with distinct IDs, and refuses an 11th', async () => {
  const store = await loadStore();

  for (let i = 0; i < 10; i += 1) {
    added(store.getState().addCommute({ ...homeToWork, name: `Ride ${i}` }));
  }
  const result = store.getState().addCommute({ ...homeToWork, name: 'Ride 10' });

  expect(result).toEqual({ ok: false, error: CommuteStoreError.Limit });
  const { commutes } = store.getState();
  expect(commutes.map((c) => c.name)).toEqual(Array.from({ length: 10 }, (_, i) => `Ride ${i}`));
  expect(new Set(commutes.map((c) => c.id)).size).toBe(10);
});

describe('renameCommute', () => {
  test('recomputes labels for an arrow name', async () => {
    const store = await loadStore();
    const { id } = added(store.getState().addCommute(homeToWork));

    const renamed = added(store.getState().renameCommute(id, ' Gym -> Office '));

    expect(renamed).toMatchObject({
      id,
      name: 'Gym -> Office',
      origin: { label: 'Gym', detail: 'West Loop' },
      destination: { label: 'Office', detail: 'Streeterville' },
    });
    expect(store.getState().commutes).toEqual([renamed]);
  });

  test('keeps the labels for a plain name', async () => {
    const store = await loadStore();
    const { id } = added(store.getState().addCommute(homeToWork));

    const renamed = added(store.getState().renameCommute(id, 'Weekday ride'));

    expect(renamed.name).toBe('Weekday ride');
    expect(renamed.origin.label).toBe('Home');
    expect(renamed.destination.label).toBe('Work');
  });

  test('rejects invalid names and unknown IDs', async () => {
    const store = await loadStore();
    const commute = added(store.getState().addCommute(homeToWork));

    expect(store.getState().renameCommute(commute.id, '')).toEqual({
      ok: false,
      error: CommuteNameError.Empty,
    });
    expect(store.getState().renameCommute('missing', 'Weekday ride')).toEqual({
      ok: false,
      error: CommuteStoreError.NotFound,
    });
    expect(store.getState().commutes).toEqual([commute]);
  });
});

test('deletes a commute by ID', async () => {
  const store = await loadStore();
  const first = added(store.getState().addCommute(homeToWork));
  const second = added(store.getState().addCommute({ ...homeToWork, name: 'Work → Home' }));

  store.getState().deleteCommute(first.id);

  expect(store.getState().commutes).toEqual([second]);
});

test('persists commutes so a rebuilt store reads them back', async () => {
  const first = await loadStore();
  const commute = added(first.getState().addCommute(homeToWork));

  const stored = JSON.parse((await AsyncStorage.getItem(COMMUTES_KEY)) ?? 'null');
  expect(stored).toEqual({ version: 1, state: { commutes: [commute] } });

  const second = await loadStore();
  expect(second.getState().commutes).toEqual([commute]);
});

test.each([
  ['unparseable JSON', '{not json'],
  [
    'an invalid commute',
    JSON.stringify({
      version: 1,
      state: { commutes: [{ id: 'a', name: '', origin: null, destination: null, createdAt: 'x' }] },
    }),
  ],
])('starts empty when storage holds %s', async (_name, raw) => {
  await AsyncStorage.setItem(COMMUTES_KEY, raw);

  const store = await loadStore();
  expect(store.getState().commutes).toEqual([]);
});
