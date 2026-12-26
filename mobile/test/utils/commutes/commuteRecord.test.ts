import { buildCommute } from '@/utils/commutes/commuteRecord';
import { OriginKind } from '@/types/journeyTypes';
import { SavedPlaceKind } from '@/types/savedPlace';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };
const CREATED = new Date('2026-11-27T12:00:01.000Z');
const pier = { id: 'I-PIER', label: 'Navy Pier', detail: 'Streeterville', ...NAVY_PIER };
const station = { id: 'I-STATION', label: 'Union Station', detail: 'West Loop', ...LOOP };

describe('buildCommute', () => {
  test('trims the title and saves only the Place IDs', () => {
    expect(
      buildCommute(
        {
          name: '  Home → Work ',
          origin: { kind: OriginKind.Place, ...station },
          destination: pier,
        },
        'c1',
        CREATED,
      ),
    ).toEqual({
      id: 'c1',
      name: 'Home → Work',
      origin: { kind: SavedPlaceKind.PlaceId, id: 'I-STATION' },
      destination: { kind: SavedPlaceKind.PlaceId, id: 'I-PIER' },
      createdAt: CREATED.toISOString(),
    });
  });

  test('saves the words the rider typed for an address without a Place ID', () => {
    const { id: _id, ...address } = { ...pier, label: '600 E Grand Ave', typed: '600 E Grand Ave' };
    const commute = buildCommute(
      { name: 'Ride', origin: station, destination: address },
      'c3',
      CREATED,
    );
    expect(commute?.destination).toEqual({
      kind: SavedPlaceKind.TypedAddress,
      text: '600 E Grand Ave',
    });
  });

  test("saves coordinates only when they came from the phone's own location", () => {
    const origin = {
      kind: OriginKind.CurrentLocation,
      label: 'My location',
      detail: null,
      ...LOOP,
    };
    expect(buildCommute({ name: 'Ride', origin, destination: pier }, 'c2', CREATED)).toMatchObject({
      origin: { kind: SavedPlaceKind.OwnLocation, ...LOOP },
    });
  });
});
