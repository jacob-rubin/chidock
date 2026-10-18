import { snapshotDocumentId, type Snapshot } from '@chidock/shared';
import { Timestamp, type Firestore } from '@google-cloud/firestore';

import type { SnapshotWriter } from './types.js';

export const LATEST_DOCUMENT_PATH = 'stations/latest';
export const SNAPSHOTS_COLLECTION = 'snapshots';
/** Matches the Firestore TTL policy on `snapshots.expireAt` (EP-07). */
export const SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;

export class FirestoreSnapshotWriter implements SnapshotWriter {
  constructor(private readonly firestore: Firestore) {}

  /** One batch, so latest and its history copy are written together or not at all. */
  async write(snapshot: Snapshot): Promise<void> {
    const latest = {
      schemaVersion: snapshot.schemaVersion,
      fetchedAt: Timestamp.fromDate(snapshot.fetchedAt),
      feedLastUpdated: snapshot.feedLastUpdated,
      stationCount: snapshot.stationCount,
      stations: snapshot.stations,
    };
    const expireAt = Timestamp.fromDate(new Date(snapshot.fetchedAt.getTime() + SNAPSHOT_TTL_MS));

    await this.firestore
      .batch()
      .set(this.firestore.doc(LATEST_DOCUMENT_PATH), latest)
      .set(
        this.firestore.collection(SNAPSHOTS_COLLECTION).doc(snapshotDocumentId(snapshot.fetchedAt)),
        { ...latest, expireAt },
      )
      .commit();
  }

  async close(): Promise<void> {
    await this.firestore.terminate();
  }
}
