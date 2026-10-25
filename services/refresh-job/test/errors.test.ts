import { describe, expect, it } from 'vitest';

import { FeedName, RefreshReason } from '../src/errors.js';

describe('error enums', () => {
  it('keep the reason strings that refresh_failed logs carry', () => {
    expect(RefreshReason).toEqual({
      InvalidConfig: 'INVALID_CONFIG',
      HttpStatus: 'HTTP_STATUS',
      Network: 'NETWORK',
      InvalidJson: 'INVALID_JSON',
      InvalidShape: 'INVALID_SHAPE',
      EmptySnapshot: 'EMPTY_SNAPSHOT',
      TooFewMatched: 'TOO_FEW_MATCHED',
      SnapshotTooLarge: 'SNAPSHOT_TOO_LARGE',
      WriteFailed: 'WRITE_FAILED',
    });
  });

  it('names feeds after their GBFS file names', () => {
    expect(FeedName).toEqual({
      StationInformation: 'station_information',
      StationStatus: 'station_status',
    });
  });
});
