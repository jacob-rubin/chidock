import type { Snapshot } from '@chidock/shared';

export enum WriteOutcome {
  Written = 'written',
  Skipped = 'skipped',
}

export interface SnapshotWriter {
  write(snapshot: Snapshot): Promise<WriteOutcome>;
  close(): Promise<void>;
}
