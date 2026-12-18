import { NEAR_RADIUS_METERS, haversineMeters, type LatLng } from '@chidock/shared/mobile';

test('the app resolves @chidock/shared source through its exports', () => {
  expect(NEAR_RADIUS_METERS).toBe(400);

  const loop: LatLng = { lat: 41.8781, lng: -87.6298 };
  const nearby: LatLng = { lat: 41.8786, lng: -87.6403 };
  expect(haversineMeters(loop, nearby)).toBeGreaterThan(0);
});
