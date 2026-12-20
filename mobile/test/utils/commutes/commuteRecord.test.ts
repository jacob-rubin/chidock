import { buildCommute, renamedCommute } from '@/utils/commutes/commuteRecord';
import type { Commute, NewCommute } from '@/types/commuteTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };
const CREATED = new Date('2026-11-27T12:00:01.000Z');

const homeToWork: NewCommute = {
  name: '  Home → Work ',
  origin: { placeName: 'Union Station', detail: 'West Loop', ...LOOP },
  destination: { placeName: 'Navy Pier', detail: 'Streeterville', ...NAVY_PIER },
};

const saved: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Home', detail: 'West Loop', ...LOOP },
  destination: { label: 'Work', detail: 'Streeterville', ...NAVY_PIER },
  createdAt: CREATED.toISOString(),
};

describe('buildCommute', () => {
  test('trims the name, labels the ends from an arrow name, and keeps only saved fields', () => {
    expect(buildCommute(homeToWork, 'c1', CREATED)).toEqual(saved);
  });

  test('labels the ends from place names when the name has no arrow', () => {
    const commute = buildCommute(
      {
        name: 'Morning ride',
        origin: { placeName: null, detail: null, ...LOOP },
        destination: { placeName: 'Navy Pier', detail: null, ...NAVY_PIER },
      },
      'c2',
      CREATED,
    );

    expect(commute.origin).toEqual({ label: 'Start', detail: null, ...LOOP });
    expect(commute.destination).toEqual({ label: 'Navy Pier', detail: null, ...NAVY_PIER });
  });
});

describe('renamedCommute', () => {
  test('relabels both ends for an arrow name', () => {
    expect(renamedCommute(saved, ' Gym -> Office ')).toEqual({
      ...saved,
      name: 'Gym -> Office',
      origin: { ...saved.origin, label: 'Gym' },
      destination: { ...saved.destination, label: 'Office' },
    });
  });

  test('keeps the labels for a plain name', () => {
    expect(renamedCommute(saved, ' Weekday ride ')).toEqual({ ...saved, name: 'Weekday ride' });
  });
});
