import { savedPlaceSubtitle, validateSavedPlaceName } from '@/utils/savedPlaces/savedPlaceName';
import { MAX_SAVED_PLACES, MAX_SAVED_PLACE_NAME_LENGTH } from '@/constants';
import { SavedPlaceNameError } from '@/types/savedPlaceTypes';
import type { SavedPlace } from '@/types/savedPlace';

const LOOP = { lat: 41.8781, lng: -87.6298 };

function place(label: string, detail: string | null = null): SavedPlace {
  return { label, detail, ...LOOP };
}

test('limits', () => {
  expect(MAX_SAVED_PLACES).toBe(10);
  expect(MAX_SAVED_PLACE_NAME_LENGTH).toBe(40);
});

describe('validateSavedPlaceName', () => {
  test('rejects blank names', () => {
    expect(validateSavedPlaceName('   ')).toBe(SavedPlaceNameError.Empty);
    expect(validateSavedPlaceName('')).toBe(SavedPlaceNameError.Empty);
  });

  test('rejects names over 40 characters after trimming', () => {
    expect(validateSavedPlaceName('a'.repeat(41))).toBe(SavedPlaceNameError.TooLong);
    expect(validateSavedPlaceName(`  ${'a'.repeat(40)}  `)).toBeNull();
    expect(validateSavedPlaceName('Work')).toBeNull();
  });
});

describe('savedPlaceSubtitle', () => {
  test('shows detail when the name matches the place label', () => {
    expect(
      savedPlaceSubtitle({
        name: 'Navy Pier',
        place: place('Navy Pier', 'Streeterville'),
      }),
    ).toBe('Streeterville');
  });

  test('falls back to the place label when unrenamed and detail is missing', () => {
    expect(
      savedPlaceSubtitle({
        name: 'Wrigley Field',
        place: place('Wrigley Field'),
      }),
    ).toBe('Wrigley Field');
  });

  test('shows place label and detail when renamed', () => {
    expect(
      savedPlaceSubtitle({
        name: 'Work',
        place: place('433 W Van Buren St', 'West Loop'),
      }),
    ).toBe('433 W Van Buren St · West Loop');
  });

  test('shows only the place label when renamed and detail is missing', () => {
    expect(
      savedPlaceSubtitle({
        name: 'Work',
        place: place('433 W Van Buren St'),
      }),
    ).toBe('433 W Van Buren St');
  });
});
