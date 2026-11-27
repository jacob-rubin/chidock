import { describe, expect, it } from 'vitest';

import * as mobile from '../src/mobile.js';

describe('@chidock/shared/mobile entry point', () => {
  it('exports only the platform-agnostic domain helpers and constants', () => {
    expect(Object.keys(mobile).sort()).toEqual([
      'DEFAULT_THRESHOLD',
      'MAX_THRESHOLD',
      'MIN_THRESHOLD',
      'NEAR_RADIUS_METERS',
      'SERVICE_AREA_RADIUS_METERS',
      'STALE_SNAPSHOT_SECONDS',
      'SelectionWarning',
      'StationMode',
      'haversineMeters',
    ]);
    expect(mobile.StationMode.Pickup).toBe('pickup');
    expect(mobile.SelectionWarning.FarDropoff).toBe('FAR_DROPOFF');
    expect(mobile.NEAR_RADIUS_METERS).toBe(400);
    expect(mobile.STALE_SNAPSHOT_SECONDS).toBe(600);
  });
});
