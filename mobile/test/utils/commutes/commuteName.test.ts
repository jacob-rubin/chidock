import { commuteSubtitle, validateName } from '@/utils/commutes/commuteName';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants';
import { CommuteNameError } from '@/types/commuteTypes';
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
