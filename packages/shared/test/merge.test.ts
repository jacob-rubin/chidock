import { describe, expect, it } from 'vitest';

import { parseStationInformation, parseStationStatus } from '../src/gbfs.js';
import { mergeFeeds } from '../src/merge.js';
import { parseSnapshot, serializeSnapshot } from '../src/snapshot.js';
import { sampleStationInformationFeed, sampleStationStatusFeed } from '../src/testing/feeds.js';
import { FIXTURE_NOW, FIXTURE_NOW_SECONDS } from '../src/testing/time.js';

const UUID_ID = 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c';

function mergeSamples() {
  return mergeFeeds(
    parseStationInformation(sampleStationInformationFeed),
    parseStationStatus(sampleStationStatusFeed),
    FIXTURE_NOW,
  );
}

function stationById(id: string) {
  const station = mergeSamples().snapshot.stations.find((s) => s.id === id);
  expect(station).toBeDefined();
  return station!;
}

describe('mergeFeeds', () => {
  it('maps a matched station to exactly the CompactStation fields', () => {
    expect(stationById('1945195957167804800')).toStrictEqual({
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
    });
  });

  it('keeps a UUID station ID unchanged', () => {
    expect(stationById(UUID_ID)).toMatchObject({
      id: UUID_ID,
      name: 'State St & Randolph St',
      bikes: 12,
    });
  });

  it('converts closed flags to false booleans', () => {
    expect(stationById('1448642188027369086')).toMatchObject({ renting: false, returning: false });
  });

  it('keeps the lightweight station and its old lastReported (no special-casing)', () => {
    expect(stationById('2213470262787437820')).toMatchObject({
      lastReported: 1777667705,
      bikes: 0,
    });
  });

  it('reports matched, unmatched, and invalid counts', () => {
    const { snapshot, stats } = mergeSamples();

    expect(stats).toEqual({
      infoCount: 7,
      statusCount: 7,
      matched: 6,
      unmatchedInfo: 1,
      unmatchedStatus: 1,
      invalidInfo: 0,
      invalidStatus: 1,
    });
    const ids = snapshot.stations.map((s) => s.id);
    expect(ids).not.toContain('1817432018476089798');
    expect(ids).not.toContain('1563139088286589020');
    expect(ids).not.toContain('1574435183219330958');
  });

  it('sorts stations by id in ascending string order', () => {
    const info = parseStationInformation(sampleStationInformationFeed);
    const status = parseStationStatus(sampleStationStatusFeed);
    const reversed = mergeFeeds(
      { ...info, stations: [...info.stations].reverse() },
      { ...status, stations: [...status.stations].reverse() },
      FIXTURE_NOW,
    );

    expect(reversed.snapshot.stations.map((s) => s.id)).toEqual([
      '1448642188027369086',
      '1594046383808335100',
      '1673851289893240864',
      '1945195957167804800',
      '2213470262787437820',
      UUID_ID,
    ]);
  });

  it('preserves ebikes <= bikes and does not derive counts from capacity', () => {
    const { snapshot } = mergeSamples();
    for (const station of snapshot.stations) {
      expect(station.ebikes).toBeLessThanOrEqual(station.bikes);
    }
    expect(stationById('1673851289893240864')).toMatchObject({
      capacity: 47,
      bikes: 10,
      ebikes: 4,
      docks: 30,
    });
  });

  it('stamps the snapshot header from the fetch time and station_status.last_updated', () => {
    const { snapshot } = mergeSamples();

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.fetchedAt).toEqual(FIXTURE_NOW);
    expect(snapshot.feedLastUpdated).toBe(FIXTURE_NOW_SECONDS - 20);
    expect(snapshot.stationCount).toBe(6);
    expect(snapshot.stations).toHaveLength(6);
  });

  it('produces a snapshot that passes validation', () => {
    const { snapshot } = mergeSamples();
    expect(parseSnapshot(serializeSnapshot(snapshot))).toEqual(snapshot);
  });

  it('handles empty feeds', () => {
    const empty = { lastUpdated: 5, stations: [], invalidCount: 0 };
    expect(mergeFeeds(empty, empty, FIXTURE_NOW).snapshot).toEqual({
      schemaVersion: 1,
      fetchedAt: FIXTURE_NOW,
      feedLastUpdated: 5,
      stationCount: 0,
      stations: [],
    });
  });
});
