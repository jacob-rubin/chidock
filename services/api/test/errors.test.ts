import { describe, expect, it } from 'vitest';

import { ErrorCode } from '../src/errors.js';

describe('ErrorCode', () => {
  it('keeps the codes that error responses carry', () => {
    expect(ErrorCode).toEqual({
      ValidationError: 'VALIDATION_ERROR',
      AppCheckRequired: 'APP_CHECK_REQUIRED',
      AppCheckInvalid: 'APP_CHECK_INVALID',
      StationNotFound: 'STATION_NOT_FOUND',
      NotFound: 'NOT_FOUND',
      RateLimited: 'RATE_LIMITED',
      MapsUpstreamError: 'MAPS_UPSTREAM_ERROR',
      SnapshotUnavailable: 'SNAPSHOT_UNAVAILABLE',
      NoUsableStation: 'NO_USABLE_STATION',
      InternalError: 'INTERNAL_ERROR',
    });
  });
});
