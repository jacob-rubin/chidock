import { midpoint, regionFor } from '@/utils/map/camera';
import { CameraKind } from '@/types/mapTypes';
import { LOOP } from '@/test/fixtures/trip';
test('a centered camera spans the given meters in both directions', () => {
  const region = regionFor(LOOP, 1200);

  expect(region.latitude).toBe(LOOP.lat);
  expect(region.longitude).toBe(LOOP.lng);
  expect(region.latitudeDelta).toBeCloseTo(1200 / 111_320, 6);
  // A degree of longitude is shorter at Chicago's latitude.
  expect(region.longitudeDelta).toBeCloseTo(
    1200 / (111_320 * Math.cos((LOOP.lat * Math.PI) / 180)),
    6,
  );
  expect(CameraKind.Center).toBe('center');
});

test('midpoint is the point halfway along the line', () => {
  const a = { lat: 41.0, lng: -87.0 };
  const b = { lat: 41.0, lng: -87.01 };
  const c = { lat: 41.0, lng: -87.03 };

  expect(midpoint([a, b, c])?.lng).toBeCloseTo(-87.015, 6);
  expect(midpoint([a])).toEqual(a);
  expect(midpoint([])).toBeNull();
});
