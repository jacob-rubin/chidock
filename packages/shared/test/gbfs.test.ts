import { describe, expect, it } from 'vitest';

import { GbfsParseError, parseStationInformation, parseStationStatus } from '../src/gbfs.js';
import { sampleStationInformationFeed, sampleStationStatusFeed } from '../src/testing/feeds.js';
import { FIXTURE_NOW_SECONDS } from '../src/testing/time.js';

const UUID_ID = 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c';
const MINIMAL_ID = '1594046383808335100';
const INVALID_STATUS_ID = '1574435183219330958';

function envelope(stations: unknown[]): unknown {
  return { last_updated: FIXTURE_NOW_SECONDS, ttl: 60, version: '2.3', data: { stations } };
}

function statusRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    station_id: '1945195957167804800',
    num_bikes_available: 2,
    num_ebikes_available: 0,
    num_docks_available: 4,
    is_renting: 1,
    is_returning: 1,
    last_reported: FIXTURE_NOW_SECONDS,
    ...overrides,
  };
}

function infoRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    station_id: '1945195957167804800',
    name: 'Knox Ave & Marquette Ave',
    lat: 41.77114,
    lon: -87.73774,
    capacity: 7,
    ...overrides,
  };
}

describe('parseStationInformation', () => {
  it('parses the sample feed and preserves unknown fields', () => {
    const feed = parseStationInformation(sampleStationInformationFeed);

    expect(feed.lastUpdated).toBe(sampleStationInformationFeed.last_updated);
    expect(feed.invalidCount).toBe(0);
    expect(feed.stations).toHaveLength(7);
    const classic = feed.stations.find((s) => s.station_id === '1945195957167804800');
    expect(classic).toMatchObject({
      name: 'Knox Ave & Marquette Ave',
      lat: 41.77114,
      lon: -87.73774,
      capacity: 7,
      short_name: 'CHI01847',
      is_charging: false,
      rental_uris: { ios: 'https://chi.lft.to/lastmile_qr_scan' },
    });
  });

  it('accepts a station missing every optional field', () => {
    const feed = parseStationInformation(sampleStationInformationFeed);
    const minimal = feed.stations.find((s) => s.station_id === MINIMAL_ID);

    expect(minimal).toEqual({
      station_id: MINIMAL_ID,
      name: 'Wells St & Concord Ln',
      lon: -87.634656,
      lat: 41.912133,
      capacity: 23,
    });
  });

  it('accepts null optional fields', () => {
    const feed = parseStationInformation(
      envelope([infoRecord({ short_name: null, address: null, region_id: null })]),
    );
    expect(feed.invalidCount).toBe(0);
    expect(feed.stations).toHaveLength(1);
  });

  it('accepts UUID station IDs unchanged', () => {
    const feed = parseStationInformation(sampleStationInformationFeed);
    expect(feed.stations.map((s) => s.station_id)).toContain(UUID_ID);
  });

  it.each([
    ['an empty station_id', { station_id: '' }],
    ['a missing name', { name: undefined }],
    ['a latitude above 90', { lat: 90.5 }],
    ['a longitude below -180', { lon: -180.5 }],
    ['a negative capacity', { capacity: -1 }],
    ['a fractional capacity', { capacity: 1.5 }],
  ])('skips and counts a station with %s', (_label, overrides) => {
    const feed = parseStationInformation(
      envelope([infoRecord(), infoRecord({ station_id: '2', ...overrides })]),
    );
    expect(feed.invalidCount).toBe(1);
    expect(feed.stations.map((s) => s.station_id)).toEqual(['1945195957167804800']);
  });
});

describe('parseStationStatus', () => {
  it('parses the sample feed, skipping and counting the invalid record', () => {
    const feed = parseStationStatus(sampleStationStatusFeed);

    expect(feed.lastUpdated).toBe(sampleStationStatusFeed.last_updated);
    expect(feed.invalidCount).toBe(1);
    expect(feed.stations).toHaveLength(7);
    expect(feed.stations.map((s) => s.station_id)).not.toContain(INVALID_STATUS_ID);
  });

  it('preserves unknown fields and accepts missing optional fields', () => {
    const feed = parseStationStatus(sampleStationStatusFeed);
    const classic = feed.stations.find((s) => s.station_id === '1945195957167804800');
    const minimal = feed.stations.find((s) => s.station_id === MINIMAL_ID);

    expect(classic).toMatchObject({
      num_bikes_disabled: 1,
      vehicle_types_available: [
        { vehicle_type_id: '1', count: 2 },
        { vehicle_type_id: '2', count: 0 },
        { vehicle_type_id: '3', count: 0 },
      ],
    });
    expect(minimal).toBeDefined();
    expect(minimal).not.toHaveProperty('num_scooters_available');
  });

  it.each([
    [1, true],
    [0, false],
    [true, true],
    [false, false],
  ])('converts is_renting/is_returning %s to %s', (raw, expected) => {
    const feed = parseStationStatus(
      envelope([statusRecord({ is_renting: raw, is_returning: raw })]),
    );
    expect(feed.stations[0]?.is_renting).toBe(expected);
    expect(feed.stations[0]?.is_returning).toBe(expected);
  });

  it('keeps is_renting and is_returning independent', () => {
    const feed = parseStationStatus(envelope([statusRecord({ is_renting: 0, is_returning: 1 })]));
    expect(feed.stations[0]).toMatchObject({ is_renting: false, is_returning: true });
  });

  it.each([
    ['is_renting: 2', { is_renting: 2 }],
    ['is_returning: "1"', { is_returning: '1' }],
    ['a negative dock count', { num_docks_available: -1 }],
    ['a fractional bike count', { num_bikes_available: 1.5 }],
    ['a missing num_ebikes_available', { num_ebikes_available: undefined }],
    ['a missing last_reported', { last_reported: undefined }],
    ['a numeric station_id', { station_id: 42 }],
  ])('skips and counts a record with %s', (_label, overrides) => {
    const feed = parseStationStatus(
      envelope([statusRecord(), statusRecord({ station_id: '2', ...overrides })]),
    );
    expect(feed.invalidCount).toBe(1);
    expect(feed.stations).toHaveLength(1);
  });
});

describe.each([
  ['parseStationInformation', parseStationInformation],
  ['parseStationStatus', parseStationStatus],
])('%s envelope validation', (_name, parse) => {
  it.each([
    ['missing data.stations', { last_updated: 1, ttl: 60, version: '2.3', data: {} }],
    [
      'non-array data.stations',
      { last_updated: 1, ttl: 60, version: '2.3', data: { stations: {} } },
    ],
    ['missing data', { last_updated: 1, ttl: 60, version: '2.3' }],
    ['missing last_updated', { ttl: 60, version: '2.3', data: { stations: [] } }],
    ['a null body', null],
    ['a string body', '{"data":{"stations":[]}}'],
    ['an array body', []],
  ])('throws GbfsParseError INVALID_SHAPE for %s', (_label, body) => {
    let caught: unknown;
    try {
      parse(body);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(GbfsParseError);
    expect((caught as GbfsParseError).reason).toBe('INVALID_SHAPE');
  });

  it('accepts an empty station list', () => {
    expect(parse(envelope([]))).toEqual({
      lastUpdated: FIXTURE_NOW_SECONDS,
      stations: [],
      invalidCount: 0,
    });
  });

  it.each(['1.1', '3.0', '2.3.1'])(
    'throws GbfsParseError INVALID_SHAPE for version %s',
    (version) => {
      let caught: unknown;
      try {
        parse({ last_updated: 1, ttl: 60, version, data: { stations: [] } });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(GbfsParseError);
      expect((caught as GbfsParseError).reason).toBe('INVALID_SHAPE');
      expect((caught as GbfsParseError).message).toContain('unsupported GBFS version');
    },
  );
});
