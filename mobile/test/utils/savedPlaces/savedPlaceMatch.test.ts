import {
  buildSavedDestination,
  destinationWithSavedName,
  findSavedPlace,
  SAME_DESTINATION_METERS,
} from '@/utils/savedPlaces/savedPlaceMatch';
import type { SavedPlace } from '@/types/savedPlace';
import type { SavedDestination } from '@/types/savedPlaceTypes';

const CREATED = new Date('2026-12-31T12:00:00.000Z');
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

const savedWork: SavedDestination = {
  id: 'sp-1',
  name: 'Work',
  place: OFFICE,
  createdAt: CREATED.toISOString(),
};

describe('buildSavedDestination', () => {
  test('uses the trimmed place label as the default name', () => {
    expect(
      buildSavedDestination({ ...OFFICE, label: '  433 W Van Buren St  ' }, 'sp-1', CREATED),
    ).toEqual({
      id: 'sp-1',
      name: '433 W Van Buren St',
      place: OFFICE,
      createdAt: CREATED.toISOString(),
    });
  });

  test('truncates long place labels to 40 characters for the saved name while keeping place.label', () => {
    const longLabel = 'The Art Institute of Chicago Modern Wing Entrance';
    const built = buildSavedDestination({ ...NAVY_PIER, label: longLabel }, 'sp-2', CREATED);

    expect(built.name).toBe(longLabel.slice(0, 40).trim());
    expect(built.name.length).toBeLessThanOrEqual(40);
    expect(built.place.label).toBe(longLabel);
  });

  test('falls back to Saved place when label is blank', () => {
    const built = buildSavedDestination({ ...NAVY_PIER, label: '   ' }, 'sp-3', CREATED);
    expect(built.name).toBe('Saved place');
    expect(built.place.label).toBe('Saved place');
  });
});

describe('findSavedPlace', () => {
  test('matches within 30 meters regardless of label or custom name', () => {
    expect(SAME_DESTINATION_METERS).toBe(30);
    // ~15 m north of OFFICE
    const nearby = { lat: OFFICE.lat + 0.00013, lng: OFFICE.lng };
    expect(findSavedPlace([savedWork], nearby)).toEqual(savedWork);
  });

  test('returns undefined beyond 30 meters', () => {
    // ~60 m north of OFFICE
    const farther = { lat: OFFICE.lat + 0.00055, lng: OFFICE.lng };
    expect(findSavedPlace([savedWork], farther)).toBeUndefined();
  });

  test('picks the closest match when multiple saved places are within range', () => {
    const closer: SavedDestination = {
      ...savedWork,
      id: 'sp-closer',
      name: 'Main entrance',
      place: { ...OFFICE, lat: OFFICE.lat + 0.00005 },
    };
    const target = { lat: OFFICE.lat + 0.00006, lng: OFFICE.lng };
    expect(findSavedPlace([savedWork, closer], target)?.id).toBe('sp-closer');
  });
});

describe('destinationWithSavedName', () => {
  test('replaces destination label with custom saved name when coordinates match', () => {
    const searched: SavedPlace = {
      label: 'Old Post Office',
      detail: '433 W Van Buren St',
      lat: OFFICE.lat + 0.0001,
      lng: OFFICE.lng,
    };
    expect(destinationWithSavedName(searched, [savedWork])).toEqual({
      ...searched,
      label: 'Work',
    });
  });

  test('returns destination unchanged when not saved', () => {
    expect(destinationWithSavedName(NAVY_PIER, [savedWork])).toEqual(NAVY_PIER);
  });
});
