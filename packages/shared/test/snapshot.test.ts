import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  type CompactStation,
  type Snapshot,
  STALE_SNAPSHOT_SECONDS,
  SnapshotJsonSchema,
  defaultSnapshotFilePath,
  isSnapshotStale,
  parseSnapshot,
  serializeSnapshot,
  snapshotAgeSeconds,
  snapshotDocumentId,
} from '../src/snapshot.js';

const FETCHED_AT = new Date('2026-10-12T08:14:00.123Z');

const STATION: CompactStation = {
  id: '1945195957167804800',
  name: 'Knox Ave & Marquette Ave',
  lat: 41.77114,
  lng: -87.73774,
  capacity: 7,
  bikes: 2,
  ebikes: 0,
  docks: 4,
  renting: true,
  returning: true,
  lastReported: 1791851617,
};

const UUID_STATION: CompactStation = {
  ...STATION,
  id: 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c',
  name: 'State St & Randolph St',
  renting: false,
};

function snapshot(stations: CompactStation[] = [STATION, UUID_STATION]): Snapshot {
  return {
    schemaVersion: 1,
    fetchedAt: FETCHED_AT,
    feedLastUpdated: 1791851680,
    stationCount: stations.length,
    stations,
  };
}

function secondsAfter(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

describe('serializeSnapshot and parseSnapshot', () => {
  it('round-trips a snapshot with a Date fetchedAt', () => {
    const original = snapshot();
    const parsed = parseSnapshot(serializeSnapshot(original));

    expect(parsed).toEqual(original);
    expect(parsed.fetchedAt).toBeInstanceOf(Date);
  });

  it('serializes compact JSON with fetchedAt as an ISO 8601 UTC string', () => {
    const json = serializeSnapshot(snapshot([STATION]));

    expect(json).not.toMatch(/\n/);
    const raw = JSON.parse(json) as Record<string, unknown>;
    expect(raw.fetchedAt).toBe('2026-10-12T08:14:00.123Z');
    expect(SnapshotJsonSchema.parse(raw)).toEqual(raw);
  });

  it('accepts a parsed object with fetchedAt as an ISO string', () => {
    const raw = JSON.parse(serializeSnapshot(snapshot())) as unknown;
    expect(parseSnapshot(raw)).toEqual(snapshot());
  });

  it('accepts a parsed object with fetchedAt as a Date (Firestore readers)', () => {
    const fromFirestore = { ...snapshot(), fetchedAt: new Date(FETCHED_AT) };
    expect(parseSnapshot(fromFirestore)).toEqual(snapshot());
  });

  it('drops fields that are not part of the snapshot format', () => {
    const raw = {
      ...JSON.parse(serializeSnapshot(snapshot([STATION]))),
      extra: 'x',
      stations: [{ ...STATION, is_charging: false }],
    };
    const parsed = parseSnapshot(raw);

    expect(parsed).not.toHaveProperty('extra');
    expect(Object.keys(parsed.stations[0] ?? {}).sort()).toEqual(Object.keys(STATION).sort());
  });

  it.each([
    ['schemaVersion 2', { schemaVersion: 2 }],
    ['a non-ISO fetchedAt', { fetchedAt: 'yesterday' }],
    ['a fetchedAt with a UTC offset', { fetchedAt: '2026-10-12T03:14:00-05:00' }],
    ['an invalid Date fetchedAt', { fetchedAt: new Date('nope') }],
    ['a stationCount that does not match stations', { stationCount: 3 }],
    ['a station with a string bike count', { stations: [{ ...STATION, bikes: '2' }] }],
    ['a station without an id', { stations: [{ ...STATION, id: '' }] }],
    ['missing stations', { stations: undefined }],
  ])('rejects %s', (_label, overrides) => {
    const raw = { ...JSON.parse(serializeSnapshot(snapshot([STATION]))), ...overrides };
    expect(() => parseSnapshot(raw)).toThrow();
  });

  it('rejects invalid JSON text and non-object input', () => {
    expect(() => parseSnapshot('{not json')).toThrow();
    expect(() => parseSnapshot(null)).toThrow();
    expect(() => parseSnapshot(42)).toThrow();
  });

  it('keeps a 2,100-station snapshot under 500 KB', () => {
    // Pessimistic but realistic: live stations average about 151 bytes (313 KB for 2,074).
    // About a third of IDs are UUIDs, names are 40+ characters, coordinates have 6 decimals.
    const stations = Array.from({ length: 2100 }, (_, i): CompactStation => ({
      id:
        i % 3 === 0
          ? `${i.toString(16).padStart(8, '0')}-5d2f-4e6a-9b7c-1d2e3f4a5b6c`
          : String(1945195957167804800n + BigInt(i)),
      name: `Public Rack - Example St & Long Avenue ${i}`,
      lat: Number((41.648501 + i * 0.000123).toFixed(6)),
      lng: Number((-87.940101 + i * 0.000123).toFixed(6)),
      capacity: 47,
      bikes: 23,
      ebikes: 12,
      docks: 24,
      renting: true,
      returning: true,
      lastReported: 1791851617,
    }));
    const bytes = Buffer.byteLength(serializeSnapshot(snapshot(stations)), 'utf8');

    expect(bytes).toBeLessThan(500_000);
  });
});

describe('snapshot age', () => {
  it('floors partial seconds', () => {
    expect(snapshotAgeSeconds(snapshot(), new Date(FETCHED_AT.getTime() + 1999))).toBe(1);
  });

  it('is 0 at fetch time and never negative', () => {
    expect(snapshotAgeSeconds(snapshot(), FETCHED_AT)).toBe(0);
    expect(snapshotAgeSeconds(snapshot(), secondsAfter(FETCHED_AT, -30))).toBe(0);
  });

  it('is stale only after STALE_SNAPSHOT_SECONDS (600)', () => {
    expect(STALE_SNAPSHOT_SECONDS).toBe(600);
    expect(isSnapshotStale(snapshot(), secondsAfter(FETCHED_AT, 600))).toBe(false);
    expect(isSnapshotStale(snapshot(), secondsAfter(FETCHED_AT, 601))).toBe(true);
  });
});

describe('snapshotDocumentId', () => {
  it('formats the fetch time as ISO 8601 with seconds precision', () => {
    expect(snapshotDocumentId(new Date('2026-10-12T08:14:00.123Z'))).toBe('2026-10-12T08:14:00Z');
    expect(snapshotDocumentId(new Date('2026-10-12T08:14:59.999Z'))).toBe('2026-10-12T08:14:59Z');
  });
});

describe('defaultSnapshotFilePath', () => {
  it('points at chidock-snapshot.json in the OS temp directory', () => {
    expect(defaultSnapshotFilePath()).toBe(path.join(os.tmpdir(), 'chidock-snapshot.json'));
  });
});
