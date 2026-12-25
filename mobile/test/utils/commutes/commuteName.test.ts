import { validateName } from '@/utils/commutes/commuteName';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants';
import { CommuteNameError } from '@/types/commuteTypes';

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
