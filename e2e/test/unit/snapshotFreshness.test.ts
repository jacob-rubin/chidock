import { describe, expect, it } from 'vitest';

import { FailureCode } from '../../src/failure.js';
import { requireSnapshotFetchedSince } from '../../src/snapshotFreshness.js';
import { caughtSync } from './helpers.js';

const FETCHED = '2026-12-13T12:02:00.000Z';

describe('requireSnapshotFetchedSince', () => {
  it('accepts a fetch at or after the scheduled run', () => {
    expect(() => requireSnapshotFetchedSince(FETCHED, FETCHED)).not.toThrow();
    expect(() => requireSnapshotFetchedSince(FETCHED, '2026-12-13T12:01:00.000Z')).not.toThrow();
  });

  it('rejects a fetch from before the scheduled run', () => {
    expect(
      caughtSync(() => requireSnapshotFetchedSince(FETCHED, '2026-12-13T12:03:00.000Z')).message,
    ).toBe(FailureCode.SnapshotStale);
  });

  it('fails closed when the scheduled run time is missing', () => {
    expect(caughtSync(() => requireSnapshotFetchedSince(FETCHED, undefined)).message).toBe(
      FailureCode.SnapshotStale,
    );
  });
});
