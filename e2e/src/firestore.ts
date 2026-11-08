import {
  Firestore,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type ReadOptions,
} from '@google-cloud/firestore';

import { E2eFailure, FailureCode } from './failure.js';

export const LATEST_DOCUMENT_PATH = 'stations/latest';
export const HISTORY_COLLECTION = 'snapshots';
const HISTORY_FIELDS = ['fetchedAt', 'stationCount'];

export interface FirestoreReadClient {
  doc(path: string): DocumentReference;
  getAll(...refsOrOptions: Array<DocumentReference | ReadOptions>): Promise<DocumentSnapshot[]>;
  terminate(): Promise<void>;
}

/** Read-only by construction: the suite must never change the live dev snapshot. */
export interface SnapshotReader {
  readLatest(): Promise<DocumentData | null>;
  readHistoryMeta(id: string): Promise<DocumentData | null>;
  close(): Promise<void>;
}

/** Same format as the refresh job's history IDs, e.g. `2026-10-12T08:14:00Z`. */
export function historyDocumentId(fetchedAt: Date): string {
  return fetchedAt.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

async function read(
  run: () => Promise<DocumentSnapshot | undefined>,
): Promise<DocumentData | null> {
  let snapshot: DocumentSnapshot | undefined;
  try {
    snapshot = await run();
  } catch {
    throw new E2eFailure(FailureCode.FirestoreReadFailed);
  }
  return snapshot?.exists ? (snapshot.data() ?? null) : null;
}

export function createSnapshotReader(
  projectId: string,
  firestore: FirestoreReadClient = new Firestore({ projectId }),
): SnapshotReader {
  return {
    readLatest: () => read(() => firestore.doc(LATEST_DOCUMENT_PATH).get()),
    readHistoryMeta: (id) =>
      read(async () => {
        const ref = firestore.doc(`${HISTORY_COLLECTION}/${id}`);
        const [snapshot] = await firestore.getAll(ref, { fieldMask: HISTORY_FIELDS });
        return snapshot;
      }),
    close: () => firestore.terminate(),
  };
}
