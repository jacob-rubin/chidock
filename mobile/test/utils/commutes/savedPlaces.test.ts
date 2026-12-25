import { SavedPlaceKind } from '@/types/savedPlace';
import { placeIdsOf, restorePlace } from '@/utils/commutes/savedPlaces';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const pier = { id: 'I-PIER', name: 'Navy Pier', address: null, lat: 41.8917, lng: -87.6086 };
const own = { kind: SavedPlaceKind.OwnLocation, ...LOOP } as const;
const saved = { kind: SavedPlaceKind.PlaceId, id: 'I-PIER' } as const;

test('lists each Place ID once and skips locations that need no lookup', () => {
  expect(placeIdsOf([own, saved, saved])).toEqual(['I-PIER']);
});

test('restores a place from the current lookup', () => {
  expect(restorePlace(saved, [pier])).toEqual({
    id: 'I-PIER',
    label: 'Navy Pier',
    detail: null,
    lat: pier.lat,
    lng: pier.lng,
  });
  expect(restorePlace(own, [])).toEqual({ label: 'Start', detail: null, ...LOOP });
});

test('returns nothing for a place Apple no longer has', () => {
  expect(restorePlace(saved, [])).toBeNull();
});
