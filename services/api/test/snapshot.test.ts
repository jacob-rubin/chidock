import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { serializeSnapshot } from '@chidock/shared';
import { Timestamp, type DocumentData } from '@google-cloud/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApiError } from '../src/errors.js';
import { FileSnapshotStore } from '../src/snapshot/fileStore.js';
import { FirestoreSnapshotStore, type FirestoreReader } from '../src/snapshot/firestoreStore.js';
import { requireSnapshot, type SnapshotStore } from '../src/snapshot/store.js';
import { InMemorySnapshotStore, captureLogger, testSnapshot } from './helpers.js';

describe('FileSnapshotStore', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'chidock-api-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('reads a serialized snapshot on every call', async () => {
    const file = path.join(dir, 'snapshot.json');
    const store = new FileSnapshotStore(file);
    const first = testSnapshot();
    await writeFile(file, serializeSnapshot(first));
    expect(await store.getLatest()).toEqual(first);

    const second = { ...first, fetchedAt: new Date(first.fetchedAt.getTime() + 60_000) };
    await writeFile(file, serializeSnapshot(second));
    expect(await store.getLatest()).toEqual(second);
  });

  it('returns null when the file does not exist', async () => {
    expect(await new FileSnapshotStore(path.join(dir, 'missing.json')).getLatest()).toBeNull();
  });

  it('rejects a malformed file', async () => {
    const file = path.join(dir, 'snapshot.json');
    await writeFile(file, '{"schemaVersion":1}');
    await expect(new FileSnapshotStore(file).getLatest()).rejects.toThrow();
  });
});

class FakeFirestore implements FirestoreReader {
  readonly reads: string[] = [];
  constructor(private readonly docs: Record<string, DocumentData>) {}

  doc(docPath: string) {
    return {
      get: async () => {
        this.reads.push(docPath);
        const data = this.docs[docPath];
        return { exists: data !== undefined, data: () => data };
      },
    };
  }
}

describe('FirestoreSnapshotStore', () => {
  it('reads stations/latest and converts the fetchedAt Timestamp', async () => {
    const snapshot = testSnapshot();
    const firestore = new FakeFirestore({
      'stations/latest': { ...snapshot, fetchedAt: Timestamp.fromDate(snapshot.fetchedAt) },
    });
    const store = new FirestoreSnapshotStore(firestore);
    expect(await store.getLatest()).toEqual(snapshot);
    await store.getLatest();
    expect(firestore.reads).toEqual(['stations/latest', 'stations/latest']);
  });

  it('returns null when the document is missing', async () => {
    expect(await new FirestoreSnapshotStore(new FakeFirestore({})).getLatest()).toBeNull();
  });
});

describe('requireSnapshot', () => {
  const failing: SnapshotStore = {
    getLatest: () => Promise.reject(new TypeError('connect ECONNREFUSED 10.0.0.1 lat=41.87')),
  };

  it('returns the snapshot', async () => {
    const snapshot = testSnapshot();
    const { log } = captureLogger();
    expect(await requireSnapshot(new InMemorySnapshotStore(snapshot), log)).toBe(snapshot);
  });

  it('throws SNAPSHOT_UNAVAILABLE when there is no snapshot', async () => {
    const { log } = captureLogger();
    const error = await requireSnapshot(new InMemorySnapshotStore(null), log).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 503, code: 'SNAPSHOT_UNAVAILABLE' });
  });

  it('throws SNAPSHOT_UNAVAILABLE when the store fails, logging only the error type', async () => {
    const { log, logs } = captureLogger();
    const error = await requireSnapshot(failing, log).catch((e) => e);
    expect(error).toMatchObject({ statusCode: 503, code: 'SNAPSHOT_UNAVAILABLE' });
    expect(logs.entries()).toEqual([
      expect.objectContaining({ event: 'snapshot_read_failed', errorType: 'TypeError' }),
    ]);
    expect(logs.text).not.toContain('ECONNREFUSED');
    expect(logs.text).not.toContain('41.87');
  });
});
