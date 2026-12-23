import { matchPlaces } from '@/utils/search/searchLogic';
import type { SavedPlace } from '@/types/commuteTypes';

const home: SavedPlace = { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 };
const work: SavedPlace = { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 };
const gym: SavedPlace = { label: 'Gym', detail: null, lat: 41.9, lng: -87.64 };

describe('matchPlaces', () => {
  test('lists every saved place for an empty query', () => {
    expect(matchPlaces([home, work, gym], '  ')).toEqual([home, work, gym]);
  });

  test('matches the label or detail, ignoring case', () => {
    expect(matchPlaces([home, work, gym], 'wor')).toEqual([work]);
    expect(matchPlaces([home, work, gym], 'north')).toEqual([work]);
    expect(matchPlaces([home, work, gym], 'Union')).toEqual([]);
  });
});
