import { SavedPlaceKind } from '@/types/savedPlace';
import { placeIdsOf, placeWithId } from '@/utils/commutes/savedPlaces';

const pier = { id: 'I-PIER', name: 'Navy Pier', address: null, lat: 41.8917, lng: -87.6086 };
const own = { kind: SavedPlaceKind.OwnLocation, lat: 41.8781, lng: -87.6298 } as const;
const typed = { kind: SavedPlaceKind.TypedAddress, text: '1 main st' } as const;
const saved = { kind: SavedPlaceKind.PlaceId, id: 'I-PIER' } as const;

test('lists each Place ID once and skips places that have none', () => {
  expect(placeIdsOf([own, typed, saved, saved])).toEqual(['I-PIER']);
});

test('restores a place from the current lookup, or nothing when Apple no longer has it', () => {
  expect(placeWithId('I-PIER', [pier])).toEqual({
    id: 'I-PIER',
    label: 'Navy Pier',
    detail: null,
    lat: pier.lat,
    lng: pier.lng,
  });
  expect(placeWithId('I-PIER', [])).toBeNull();
});
