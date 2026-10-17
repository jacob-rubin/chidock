import { describe, expect, it } from 'vitest';

import { haversineMeters } from '../src/geo.js';

describe('haversineMeters', () => {
  it('measures one degree of latitude as about 111,195 m', () => {
    const meters = haversineMeters({ lat: 41, lng: -87 }, { lat: 42, lng: -87 });
    expect(Math.abs(meters - 111_195)).toBeLessThan(1);
  });

  it('returns 0 for the distance from a point to itself', () => {
    const loop = { lat: 41.8781, lng: -87.6298 };
    expect(haversineMeters(loop, loop)).toBe(0);
  });

  it('is symmetric', () => {
    const a = { lat: 41.8781, lng: -87.6298 };
    const b = { lat: 41.77114, lng: -87.73774 };
    expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 9);
  });
});
