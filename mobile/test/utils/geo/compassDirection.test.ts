import { LOOP } from '@/constants/mapCenter';
import { CompassDirection, compassDirection } from '@/utils/geo/compassDirection';

test('a point three kilometres due south is south of the origin', () => {
  expect(compassDirection(LOOP, { lat: LOOP.lat - 0.027, lng: LOOP.lng })).toBe(
    CompassDirection.South,
  );
});

test.each([
  [0.027, 0, CompassDirection.North],
  [0.02, 0.03, CompassDirection.Northeast],
  [0, 0.036, CompassDirection.East],
  [-0.02, 0.03, CompassDirection.Southeast],
  [-0.027, 0, CompassDirection.South],
  [-0.02, -0.03, CompassDirection.Southwest],
  [0, -0.036, CompassDirection.West],
  [0.02, -0.03, CompassDirection.Northwest],
])('compassDirection handles each intercardinal sector', (latOffset, lngOffset, expected) => {
  expect(compassDirection(LOOP, { lat: LOOP.lat + latOffset, lng: LOOP.lng + lngOffset })).toBe(
    expected,
  );
});
