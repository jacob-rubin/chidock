import { DistanceUnit } from '@/types/distanceUnit';
import { formatDistance } from '@/utils/format';

test.each([
  [4, '10 yd'],
  [55, '60 yd'],
  [155, '170 yd'],
  [161, '0.1 mi'],
  [400, '0.3 mi'],
  [1500, '0.9 mi'],
  [2414, '1.5 mi'],
])('formatDistance(%i, imperial) returns %s', (meters, expected) => {
  expect(formatDistance(meters, DistanceUnit.Imperial)).toBe(expected);
});

test.each([
  [207, '210 m'],
  [4, '10 m'],
  [995, '1.0 km'],
  [1000, '1.0 km'],
  [1049, '1.1 km'],
  [2412, '2.4 km'],
])('formatDistance(%i, metric) returns %s', (meters, expected) => {
  expect(formatDistance(meters, DistanceUnit.Metric)).toBe(expected);
});
