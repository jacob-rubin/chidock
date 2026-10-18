import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { serializeSnapshot, type Snapshot } from '@chidock/shared';

import type { SnapshotWriter } from './types.js';

/** Writes to a temp file in the same directory, then renames it over the target. */
export class FileSnapshotWriter implements SnapshotWriter {
  constructor(readonly path: string) {}

  async write(snapshot: Snapshot): Promise<void> {
    const temp = path.join(
      path.dirname(this.path),
      `.${path.basename(this.path)}.${randomUUID()}.tmp`,
    );
    try {
      await writeFile(temp, serializeSnapshot(snapshot));
      await rename(temp, this.path);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }

  async close(): Promise<void> {}
}
