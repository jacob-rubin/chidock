import { parseSnapshot, type Snapshot } from '@chidock/shared';
import { Timestamp, type DocumentData } from '@google-cloud/firestore';

import type { SnapshotStore } from './store.js';

/** The subset of `Firestore` the store uses; the API only ever reads. */
export interface FirestoreReader {
  doc(path: string): { get(): Promise<{ exists: boolean; data(): DocumentData | undefined }> };
}

export class FirestoreSnapshotStore implements SnapshotStore {
  constructor(private readonly firestore: FirestoreReader) {}

  /** A direct get on every call; the spec rules out caching for v1. */
  async getLatest(): Promise<Snapshot | null> {
    const doc = await this.firestore.doc('stations/latest').get();
    const data = doc.exists ? doc.data() : undefined;
    if (data === undefined) return null;
    const { fetchedAt } = data;
    return parseSnapshot({
      ...data,
      fetchedAt: fetchedAt instanceof Timestamp ? fetchedAt.toDate() : fetchedAt,
    });
  }
}
