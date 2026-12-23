import {
  commuteIcon,
  commuteSubtitle,
  endLabels,
  labelsFromName,
  validateName,
} from '@/utils/commutes/commuteName';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants';
import { CommuteIcon, CommuteNameError } from '@/types/commuteTypes';
import type { SavedPlace } from '@/types/savedPlace';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

function place(label: string, at = LOOP, detail: string | null = null): SavedPlace {
  return { label, detail, ...at };
}

test('limits', () => {
  expect(MAX_COMMUTES).toBe(10);
  expect(MAX_COMMUTE_NAME_LENGTH).toBe(40);
});

describe('validateName', () => {
  test('rejects blank names', () => {
    expect(validateName('   ')).toBe(CommuteNameError.Empty);
    expect(validateName('')).toBe(CommuteNameError.Empty);
  });

  test('rejects names over 40 characters after trimming', () => {
    expect(validateName('a'.repeat(41))).toBe(CommuteNameError.TooLong);
    expect(validateName(`  ${'a'.repeat(40)}  `)).toBeNull();
    expect(validateName('Home → Work')).toBeNull();
  });
});

describe('labelsFromName', () => {
  test('splits "A → B" and "A -> B"', () => {
    expect(labelsFromName('Home → Work')).toEqual({ origin: 'Home', destination: 'Work' });
    expect(labelsFromName('Gym -> Office')).toEqual({ origin: 'Gym', destination: 'Office' });
  });

  test('splits on the first arrow', () => {
    expect(labelsFromName('A → B → C')).toEqual({ origin: 'A', destination: 'B → C' });
  });

  test('returns null without an arrow or with an empty side', () => {
    expect(labelsFromName('Morning ride')).toBeNull();
    expect(labelsFromName('→ Work')).toBeNull();
    expect(labelsFromName('Home ->  ')).toBeNull();
  });
});

describe('endLabels', () => {
  test('uses the name when it has the arrow form', () => {
    expect(
      endLabels({
        name: 'Home → Work',
        origin: { placeName: null, detail: null, ...LOOP },
        destination: { placeName: 'Navy Pier', detail: null, ...NAVY_PIER },
      }),
    ).toEqual({ origin: 'Home', destination: 'Work' });
  });

  test('otherwise uses the place names, with "Start" for the current location', () => {
    expect(
      endLabels({
        name: 'Morning ride',
        origin: { placeName: null, detail: null, ...LOOP },
        destination: { placeName: 'Wrigley Field', detail: null, ...NAVY_PIER },
      }),
    ).toEqual({ origin: 'Start', destination: 'Wrigley Field' });
    expect(
      endLabels({
        name: 'Morning ride',
        origin: { placeName: 'Union Station', detail: null, ...LOOP },
        destination: { placeName: 'Navy Pier', detail: null, ...NAVY_PIER },
      }),
    ).toEqual({ origin: 'Union Station', destination: 'Navy Pier' });
  });
});

test('commuteIcon matches home and work case-insensitively', () => {
  expect(commuteIcon(' home ')).toBe(CommuteIcon.Home);
  expect(commuteIcon('Work')).toBe(CommuteIcon.Work);
  expect(commuteIcon('Gym')).toBe(CommuteIcon.Place);
  expect(commuteIcon('Homework')).toBe(CommuteIcon.Place);
});

describe('commuteSubtitle', () => {
  test('uses the details of both ends', () => {
    expect(
      commuteSubtitle({
        origin: place('Home', LOOP, 'West Loop'),
        destination: place('Work', NAVY_PIER, 'River North'),
      }),
    ).toBe('West Loop to River North');
  });

  test('falls back to the labels', () => {
    expect(
      commuteSubtitle({ origin: place('Start'), destination: place('Wrigley Field', NAVY_PIER) }),
    ).toBe('Start to Wrigley Field');
  });
});
