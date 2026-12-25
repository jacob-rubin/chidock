import { filterRecentPlaces } from '@/utils/search/recentPlaces';
import type { PlaceDetails } from '@/types/placeDetails';

const home: PlaceDetails = { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 };
const work: PlaceDetails = { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 };
const gym: PlaceDetails = { label: 'Gym', detail: null, lat: 41.9, lng: -87.64 };

describe('filterRecentPlaces', () => {
  test('lists every recent place for an empty query', () => {
    expect(filterRecentPlaces([home, work, gym], '  ')).toEqual([home, work, gym]);
  });

  test('matches the label or detail, ignoring case', () => {
    expect(filterRecentPlaces([home, work, gym], 'wor')).toEqual([work]);
    expect(filterRecentPlaces([home, work, gym], 'north')).toEqual([work]);
    expect(filterRecentPlaces([home, work, gym], 'Union')).toEqual([]);
  });
});
