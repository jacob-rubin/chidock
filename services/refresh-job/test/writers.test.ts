import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  mergeFeeds,
  parseSnapshot,
  parseStationInformation,
  parseStationStatus,
} from '@chidock/shared';
import {
  FIXTURE_NOW,
  sampleStationInformationFeed,
  sampleStationStatusFeed,
} from '@chidock/shared/testing';
import { Timestamp, type Firestore } from '@google-cloud/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FileSnapshotWriter } from '../src/writers/file.js';
import { FirestoreSnapshotWriter } from '../src/writers/firestore.js';

const snapshot = mergeFeeds(
  parseStationInformation(sampleStationInformationFeed),
  parseStationStatus(sampleStationStatusFeed),
  new Date('2026-10-14T15:02:07.311Z'),
).snapshot;

describe('FileSnapshotWriter', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'chidock-writer-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes a snapshot that parseSnapshot round-trips', async () => {
    const file = path.join(dir, 'snapshot.json');
    await new FileSnapshotWriter(file).write(snapshot);
    expect(parseSnapshot(await readFile(file, 'utf8'))).toEqual(snapshot);
  });

  it('replaces an existing file and leaves no temp file behind', async () => {
    const file = path.join(dir, 'snapshot.json');
    await writeFile(file, 'old contents');
    const writer = new FileSnapshotWriter(file);
    await writer.write(snapshot);
    const later = { ...snapshot, fetchedAt: FIXTURE_NOW };
    await writer.write(later);
    expect(parseSnapshot(await readFile(file, 'utf8'))).toEqual(later);
    expect(await readdir(dir)).toEqual(['snapshot.json']);
  });

  it('cleans up its temp file and rejects when the final rename fails', async () => {
    const target = path.join(dir, 'snapshot.json');
    await mkdir(target);
    await writeFile(path.join(target, 'keep'), 'x');
    await expect(new FileSnapshotWriter(target).write(snapshot)).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['snapshot.json']);
    expect(await readdir(target)).toEqual(['keep']);
  });

  it('close is a no-op', async () => {
    await expect(new FileSnapshotWriter(path.join(dir, 's.json')).close()).resolves.toBeUndefined();
  });
});

interface FakeBatch {
  sets: { path: string; data: Record<string, unknown> }[];
  commits: number;
}

function fakeFirestore(): { firestore: Firestore; batches: FakeBatch[]; terminated: () => number } {
  const batches: FakeBatch[] = [];
  let terminated = 0;
  const fake = {
    doc: (docPath: string) => ({ path: docPath }),
    collection: (collectionPath: string) => ({
      doc: (id: string) => ({ path: `${collectionPath}/${id}` }),
    }),
    batch: () => {
      const batch: FakeBatch = { sets: [], commits: 0 };
      batches.push(batch);
      const api = {
        set(ref: { path: string }, data: Record<string, unknown>) {
          batch.sets.push({ path: ref.path, data });
          return api;
        },
        async commit() {
          batch.commits += 1;
          return [];
        },
      };
      return api;
    },
    async terminate() {
      terminated += 1;
    },
  };
  return { firestore: fake as unknown as Firestore, batches, terminated: () => terminated };
}

describe('FirestoreSnapshotWriter', () => {
  it('sets stations/latest and the history document in one committed batch', async () => {
    const { firestore, batches } = fakeFirestore();
    await new FirestoreSnapshotWriter(firestore).write(snapshot);

    expect(batches).toHaveLength(1);
    const [batch] = batches;
    expect(batch!.commits).toBe(1);
    expect(batch!.sets.map((s) => s.path)).toEqual([
      'stations/latest',
      'snapshots/2026-10-14T15:02:07Z',
    ]);

    const latest = {
      schemaVersion: 1,
      fetchedAt: Timestamp.fromDate(snapshot.fetchedAt),
      feedLastUpdated: snapshot.feedLastUpdated,
      stationCount: 6,
      stations: snapshot.stations,
    };
    expect(batch!.sets[0]!.data).toEqual(latest);
    expect(batch!.sets[1]!.data).toEqual({
      ...latest,
      expireAt: Timestamp.fromDate(new Date('2026-10-15T15:02:07.311Z')),
    });
  });

  it('close terminates the client', async () => {
    const fake = fakeFirestore();
    await new FirestoreSnapshotWriter(fake.firestore).close();
    expect(fake.terminated()).toBe(1);
  });
});
