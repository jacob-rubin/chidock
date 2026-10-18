import {
  mergeFeeds,
  parseSnapshot,
  parseStationInformation,
  parseStationStatus,
  snapshotDocumentId,
} from '@chidock/shared';
import {
  FIXTURE_NOW,
  sampleStationInformationFeed,
  sampleStationStatusFeed,
} from '@chidock/shared/testing';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { RefreshError } from '../../src/errors.js';
import { runRefresh, type RefreshResult } from '../../src/run.js';
import { FirestoreSnapshotWriter } from '../../src/writers/firestore.js';
import { TEST_CONFIG, captureRejection, fakeFetch, type FeedReply } from '../helpers.js';

const PROJECT_ID = 'demo-chidock';
const DAY_MS = 24 * 60 * 60 * 1000;
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
if (!emulatorHost) {
  throw new Error('FIRESTORE_EMULATOR_HOST is not set; run pnpm test:integration');
}

const T1 = FIXTURE_NOW;
const T2 = new Date(FIXTURE_NOW.getTime() + 60_000);

async function clearEmulator(): Promise<void> {
  const response = await fetch(
    `http://${emulatorHost}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  expect(response.ok).toBe(true);
}

async function refresh(
  at: Date,
  replies?: { info?: FeedReply; status?: FeedReply },
): Promise<RefreshResult> {
  const writer = new FirestoreSnapshotWriter(new Firestore({ projectId: PROJECT_ID }));
  try {
    return await runRefresh({
      config: TEST_CONFIG,
      writer,
      fetchImpl: fakeFetch(replies).fetchImpl,
      now: () => at,
    });
  } finally {
    await writer.close();
  }
}

const expectedSnapshot = (fetchedAt: Date) =>
  mergeFeeds(
    parseStationInformation(sampleStationInformationFeed),
    parseStationStatus(sampleStationStatusFeed),
    fetchedAt,
  ).snapshot;

describe('refresh job against the Firestore emulator', () => {
  let db: Firestore;

  beforeAll(() => {
    db = new Firestore({ projectId: PROJECT_ID });
  });

  afterAll(async () => {
    await db.terminate();
  });

  beforeEach(clearEmulator);

  it('writes stations/latest and snapshots/<id> with expireAt 24 h after fetchedAt', async () => {
    await refresh(T1);

    const latest = await db.doc('stations/latest').get();
    expect(latest.exists).toBe(true);
    const data = latest.data()!;
    expect(data.schemaVersion).toBe(1);
    expect(data.stationCount).toBe(6);
    expect(data.stations).toHaveLength(6);
    expect(data.fetchedAt).toBeInstanceOf(Timestamp);
    expect((data.fetchedAt as Timestamp).toMillis()).toBe(T1.getTime());
    expect(parseSnapshot({ ...data, fetchedAt: (data.fetchedAt as Timestamp).toDate() })).toEqual(
      expectedSnapshot(T1),
    );

    const history = await db.collection('snapshots').get();
    expect(history.docs.map((d) => d.id)).toEqual([snapshotDocumentId(T1)]);
    const { expireAt, ...rest } = history.docs[0]!.data();
    expect(rest).toEqual(data);
    expect(expireAt).toBeInstanceOf(Timestamp);
    expect((expireAt as Timestamp).toMillis() - (data.fetchedAt as Timestamp).toMillis()).toBe(
      DAY_MS,
    );
  });

  it('leaves stations/latest untouched and adds no snapshot when a later run fails', async () => {
    await refresh(T1);
    const before = (await db.doc('stations/latest').get()).data()!;

    const error = await captureRejection(
      refresh(T2, { status: { response: () => new Response('down', { status: 503 }) } }),
    );
    expect(error).toBeInstanceOf(RefreshError);
    expect((error as RefreshError).reason).toBe('HTTP_STATUS');

    const after = (await db.doc('stations/latest').get()).data()!;
    expect((after.fetchedAt as Timestamp).isEqual(before.fetchedAt as Timestamp)).toBe(true);
    expect(after.stationCount).toBe(before.stationCount);
    expect(after).toEqual(before);

    const history = await db.collection('snapshots').get();
    expect(history.docs.map((d) => d.id)).toEqual([snapshotDocumentId(T1)]);
  });

  it('overwrites stations/latest and adds a second snapshot on the next successful run', async () => {
    await refresh(T1);
    await refresh(T2);

    const latest = (await db.doc('stations/latest').get()).data()!;
    expect((latest.fetchedAt as Timestamp).toMillis()).toBe(T2.getTime());

    const history = await db.collection('snapshots').get();
    expect(history.docs.map((d) => d.id).sort()).toEqual([
      snapshotDocumentId(T1),
      snapshotDocumentId(T2),
    ]);
  });
});
