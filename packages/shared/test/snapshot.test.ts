import { describe, expect, it } from 'vitest';

import { STALE_SNAPSHOT_SECONDS, isSnapshotStale, snapshotAgeSeconds } from '../src/snapshot.js';

const FETCHED_AT = new Date('2026-10-12T08:14:00.123Z');
const secondsAfter = (seconds: number) => new Date(FETCHED_AT.getTime() + seconds * 1000);

describe('snapshot age', () => {
  it('floors partial seconds and never goes negative', () => {
    expect(snapshotAgeSeconds(FETCHED_AT, secondsAfter(1.999))).toBe(1);
    expect(snapshotAgeSeconds(FETCHED_AT, FETCHED_AT)).toBe(0);
    expect(snapshotAgeSeconds(FETCHED_AT, secondsAfter(-30))).toBe(0);
  });

  it('is stale only after STALE_SNAPSHOT_SECONDS', () => {
    expect(STALE_SNAPSHOT_SECONDS).toBe(600);
    expect(isSnapshotStale(FETCHED_AT, secondsAfter(600))).toBe(false);
    expect(isSnapshotStale(FETCHED_AT, secondsAfter(601))).toBe(true);
  });
});
