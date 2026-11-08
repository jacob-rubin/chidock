import type { DocumentData } from '@google-cloud/firestore';
import { describe, expect, it } from 'vitest';

import { FailureCode } from '../../src/failure.js';
import {
  createSnapshotReader,
  historyDocumentId,
  type FirestoreReadClient,
} from '../../src/firestore.js';
import { caught, expectNoLeaks } from './helpers.js';

interface FakeRef {
  path: string;
  get(): Promise<FakeSnapshot>;
}

interface FakeSnapshot {
  exists: boolean;
  data(): DocumentData | undefined;
}

function fakeFirestore(docs: Record<string, DocumentData>, failure?: Error) {
  const calls: string[] = [];
  const snapshot = (path: string): FakeSnapshot => {
    if (failure) throw failure;
    return { exists: path in docs, data: () => docs[path] };
  };
  const client = {
    doc(path: string): FakeRef {
      calls.push(`doc ${path}`);
      return {
        path,
        get: async () => {
          calls.push(`get ${path}`);
          return snapshot(path);
        },
      };
    },
    async getAll(...args: Array<FakeRef | { fieldMask?: string[] }>) {
      const [ref, options] = args as [FakeRef, { fieldMask?: string[] }];
      calls.push(`getAll ${ref.path} ${JSON.stringify(options.fieldMask)}`);
      return [snapshot(ref.path)];
    },
    async terminate() {
      calls.push('terminate');
    },
  };
  return { calls, client: client as unknown as FirestoreReadClient };
}

describe('createSnapshotReader', () => {
  it('reads stations/latest and returns null when it is missing', async () => {
    const latest = { stationCount: 2 };
    const present = fakeFirestore({ 'stations/latest': latest });
    expect(await createSnapshotReader('p', present.client).readLatest()).toEqual(latest);
    expect(present.calls).toEqual(['doc stations/latest', 'get stations/latest']);

    const missing = fakeFirestore({});
    expect(await createSnapshotReader('p', missing.client).readLatest()).toBeNull();
  });

  it('reads only history metadata fields', async () => {
    const meta = { stationCount: 2 };
    const { calls, client } = fakeFirestore({ 'snapshots/2026-11-07T18:00:00Z': meta });
    const reader = createSnapshotReader('p', client);

    expect(await reader.readHistoryMeta('2026-11-07T18:00:00Z')).toEqual(meta);
    expect(await reader.readHistoryMeta('2026-11-07T17:55:00Z')).toBeNull();
    expect(calls).toEqual([
      'doc snapshots/2026-11-07T18:00:00Z',
      'getAll snapshots/2026-11-07T18:00:00Z ["fetchedAt","stationCount"]',
      'doc snapshots/2026-11-07T17:55:00Z',
      'getAll snapshots/2026-11-07T17:55:00Z ["fetchedAt","stationCount"]',
    ]);
  });

  it('maps read errors to FIRESTORE_READ_FAILED without their text', async () => {
    const { client } = fakeFirestore({}, new Error('PERMISSION_DENIED TOKEN-SENTINEL-1234'));
    const reader = createSnapshotReader('p', client);
    for (const read of [reader.readLatest(), reader.readHistoryMeta('x')]) {
      const error = await caught(read);
      expect(error.message).toBe(FailureCode.FirestoreReadFailed);
      expectNoLeaks(`${error.message} ${error.stack}`);
    }
  });

  it('exposes reads and close only', async () => {
    const { calls, client } = fakeFirestore({});
    const reader = createSnapshotReader('p', client);
    expect(Object.keys(reader).sort()).toEqual(['close', 'readHistoryMeta', 'readLatest']);
    await reader.close();
    expect(calls).toEqual(['terminate']);
  });
});

describe('historyDocumentId', () => {
  it('matches the refresh job history ID format', () => {
    expect(historyDocumentId(new Date('2026-11-07T18:00:05.123Z'))).toBe('2026-11-07T18:00:05Z');
  });
});
