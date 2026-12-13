import { FailureCode, ensure } from './failure.js';

/** The deployed nearby check fails closed unless this fetch is at least the scheduled run. */
export function requireSnapshotFetchedSince(fetchedAt: string, minimum: string | undefined): void {
  const fetched = Date.parse(fetchedAt);
  const floor = Date.parse(minimum ?? '');
  ensure(
    Number.isFinite(fetched) && Number.isFinite(floor) && fetched >= floor,
    FailureCode.SnapshotStale,
  );
}
