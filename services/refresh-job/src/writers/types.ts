import type { Snapshot } from '@chidock/shared';

export interface SnapshotWriter {
  write(snapshot: Snapshot): Promise<void>;
  close(): Promise<void>;
}
