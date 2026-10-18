import { Firestore, Timestamp } from '@google-cloud/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FirestoreSnapshotStore } from '../../src/snapshot/firestoreStore.js';
import { testSnapshot } from '../helpers.js';

let firestore: Firestore;

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('FIRESTORE_EMULATOR_HOST is not set; run pnpm test:integration');
  }
  firestore = new Firestore({ projectId: 'demo-chidock' });
});

beforeEach(async () => {
  await firestore.recursiveDelete(firestore.collection('stations'));
});

afterAll(async () => {
  await firestore?.terminate();
});

describe('FirestoreSnapshotStore against the emulator', () => {
  it('reads stations/latest written with a Timestamp fetchedAt', async () => {
    const snapshot = testSnapshot();
    await firestore
      .doc('stations/latest')
      .set({ ...snapshot, fetchedAt: Timestamp.fromDate(snapshot.fetchedAt) });

    expect(await new FirestoreSnapshotStore(firestore).getLatest()).toEqual(snapshot);
  });

  it('returns null when stations/latest does not exist', async () => {
    expect(await new FirestoreSnapshotStore(firestore).getLatest()).toBeNull();
  });
});
