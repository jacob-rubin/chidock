import { matchSavedPlaces } from '@/utils/search/searchLogic';
import type { SavedPlace } from '@/types/commuteTypes';

const home: SavedPlace = { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 };
const work: SavedPlace = { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 };
const gym: SavedPlace = { label: 'Gym', detail: null, lat: 41.9, lng: -87.64 };

describe('matchSavedPlaces', () => {
  test('lists every saved place for an empty query', () => {
    expect(matchSavedPlaces([home, work, gym], '  ')).toEqual([home, work, gym]);
  });

  test('matches the label or detail, ignoring case', () => {
    expect(matchSavedPlaces([home, work, gym], 'wor')).toEqual([work]);
    expect(matchSavedPlaces([home, work, gym], 'north')).toEqual([work]);
    expect(matchSavedPlaces([home, work, gym], 'Union')).toEqual([]);
  });
});
