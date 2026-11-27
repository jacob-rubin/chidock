import { haversineMeters as sharedHaversineMeters } from '../../../../packages/shared/src/geo.js';
import { haversineMeters } from '../../src/geo/distance';
import type { LatLng } from '../../src/geo/types';

const chicagoPairs: Array<readonly [LatLng, LatLng]> = [
  [
    { lat: 41.8781, lng: -87.6298 },
    { lat: 41.8786, lng: -87.6403 },
  ],
  [
    { lat: 41.9484, lng: -87.6553 },
    { lat: 41.9254, lng: -87.6528 },
  ],
  [
    { lat: 41.8663, lng: -87.617 },
    { lat: 41.7943, lng: -87.5907 },
  ],
];

test.each(chicagoPairs)('haversine matches the shared implementation', (from, to) => {
  expect(Math.abs(haversineMeters(from, to) - sharedHaversineMeters(from, to))).toBeLessThan(0.5);
});
