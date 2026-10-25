import { readFile } from 'node:fs/promises';

import { parseSnapshot, type Snapshot } from '@chidock/shared';

import type { SnapshotStore } from './store.js';

export class FileSnapshotStore implements SnapshotStore {
  constructor(readonly path: string) {}

  async getLatest(): Promise<Snapshot | null> {
    let text: string;
    try {
      text = await readFile(this.path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    return parseSnapshot(text);
  }
}
