import { STALE_SNAPSHOT_SECONDS } from '@chidock/shared/mobile';
import type { SnapshotAge } from '@/types/snapshotTypes';

export function snapshotAge(meta: SnapshotAge, receivedAtMs: number, nowMs: number): SnapshotAge {
  const elapsedMs = Math.max(0, nowMs - receivedAtMs);
  const ageSeconds = meta.ageSeconds + Math.floor(elapsedMs / 1000);
  return { ageSeconds, stale: meta.stale || ageSeconds > STALE_SNAPSHOT_SECONDS };
}
