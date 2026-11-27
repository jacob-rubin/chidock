import * as shared from '../../../../packages/shared/src/selection.js';
import {
  DEFAULT_THRESHOLD,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  NEAR_RADIUS_METERS,
  SERVICE_AREA_RADIUS_METERS,
  STALE_AFTER_SECONDS,
} from '../../src/geo/constants';

test('station-selection constants match the shared backend domain', () => {
  expect(NEAR_RADIUS_METERS).toBe(shared.NEAR_RADIUS_METERS);
  expect(SERVICE_AREA_RADIUS_METERS).toBe(shared.SERVICE_AREA_RADIUS_METERS);
  expect(DEFAULT_THRESHOLD).toBe(shared.DEFAULT_THRESHOLD);
  expect(MIN_THRESHOLD).toBe(shared.MIN_THRESHOLD);
  expect(MAX_THRESHOLD).toBe(shared.MAX_THRESHOLD);
});

test('station data becomes stale after ten minutes', () => {
  expect(STALE_AFTER_SECONDS).toBe(600);
});
