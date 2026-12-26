import { toSavedPlace } from '@/utils/search/recentPlaces';
import { savedPlaceSchema } from '@/types/savedPlace';
import { buildCommute } from '@/utils/commutes/commuteRecord';
import type { Commute, NewCommute } from '@/types/commuteTypes';
import { OriginKind } from '@/types/journeyTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };
const CREATED = new Date('2026-11-27T12:00:01.000Z');

const homeToWork: NewCommute = {
  name: '  Home → Work ',
  origin: { kind: OriginKind.Place, label: 'Union Station', detail: 'West Loop', ...LOOP },
  destination: { label: 'Navy Pier', detail: 'Streeterville', ...NAVY_PIER },
};

const saved: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Union Station', detail: 'West Loop', ...LOOP },
  destination: { label: 'Navy Pier', detail: 'Streeterville', ...NAVY_PIER },
  createdAt: CREATED.toISOString(),
};

describe('buildCommute', () => {
  test('trims the title and saves the selected places even when the title contains an arrow', () => {
    expect(buildCommute(homeToWork, 'c1', CREATED)).toEqual(saved);
  });

  test('uses Start for the current location', () => {
    const commute = buildCommute(
      {
        name: 'Morning ride',
        origin: { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, ...LOOP },
        destination: { label: 'Navy Pier', detail: null, ...NAVY_PIER },
      },
      'c2',
      CREATED,
    );

    expect(commute.origin).toEqual({ label: 'Start', detail: null, ...LOOP });
    expect(commute.destination).toEqual({ label: 'Navy Pier', detail: null, ...NAVY_PIER });
  });
});

test('retains Apple references through selection and validated storage', () => {
  const result = {
    name: homeToWork.destination.label,
    address: null,
    ...NAVY_PIER,
    applePlaceId: 'opaque',
  };
  const endpoint = toSavedPlace(result);
  expect(endpoint.applePlaceId).toBe('opaque');
  const commute = buildCommute(
    { ...homeToWork, origin: endpoint, destination: endpoint },
    'id',
    CREATED,
  );
  expect(commute.origin.applePlaceId).toBe('opaque');
  expect(commute.destination.applePlaceId).toBe('opaque');
  expect(savedPlaceSchema.parse(endpoint).applePlaceId).toBe('opaque');
});
