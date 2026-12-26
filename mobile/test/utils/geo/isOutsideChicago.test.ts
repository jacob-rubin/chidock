import { LOOP } from '@/constants';
import { isOutsideChicago } from '@/utils/geo/isOutsideChicago';

const METERS_PER_DEGREE_LAT = 111_195;
const north = (meters: number) => ({
  lat: LOOP.lat + meters / METERS_PER_DEGREE_LAT,
  lng: LOOP.lng,
});

test.each([
  [0, false],
  [49_900, false],
  [50_100, true],
])('%i m from the Loop: %s', (meters, expected) => {
  expect(isOutsideChicago(north(meters))).toBe(expected);
});
