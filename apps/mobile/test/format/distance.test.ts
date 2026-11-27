import { formatDistance } from '../../src/format';

test.each([
  [207, '210 m'],
  [4, '10 m'],
  [995, '1.0 km'],
  [2412, '2.4 km'],
])('formatDistance(%i) returns %s', (meters, expected) => {
  expect(formatDistance(meters)).toBe(expected);
});
