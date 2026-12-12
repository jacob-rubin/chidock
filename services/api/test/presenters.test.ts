import {
  FIXTURE_NOW,
  FIXTURE_NOW_SECONDS,
  makeSnapshot,
  makeStation,
} from '@chidock/shared/testing';
import { StationMode } from '@chidock/shared';
import { describe, expect, it } from 'vitest';

import { toSnapshotMeta, toStationDto } from '../src/presenters.js';
import { SnapshotMetaSchema, StationDtoSchema } from '../src/schemas.js';

const station = makeStation({
  id: '42',
  name: 'State St & Adams St',
  lat: 41.8794,
  lng: -87.6277,
  capacity: 27,
  bikes: 6,
  ebikes: 2,
  docks: 1,
  lastReported: FIXTURE_NOW_SECONDS - 23,
});

describe('toStationDto', () => {
  it('maps the station without distance or threshold by default', () => {
    const dto = toStationDto(station);
    expect(dto).toEqual({
      id: '42',
      name: 'State St & Adams St',
      lat: 41.8794,
      lng: -87.6277,
      capacity: 27,
      bikes: 6,
      ebikes: 2,
      docks: 1,
      renting: true,
      returning: true,
      lastReportedAt: new Date((FIXTURE_NOW_SECONDS - 23) * 1000).toISOString(),
    });
    expect(StationDtoSchema.parse(dto)).toEqual(dto);
  });

  it('rounds the distance to whole meters', () => {
    expect(toStationDto(station, { distanceMeters: 228.4 }).distanceMeters).toBe(228);
    expect(toStationDto(station, { distanceMeters: 228.5 }).distanceMeters).toBe(229);
  });

  it('reports meetsThreshold for the given mode and minimum', () => {
    const now = FIXTURE_NOW;
    const { Pickup, Dropoff } = StationMode;
    expect(toStationDto(station, { mode: Pickup, min: 6, now }).meetsThreshold).toBe(true);
    expect(toStationDto(station, { mode: Pickup, min: 7, now }).meetsThreshold).toBe(false);
    expect(toStationDto(station, { mode: Dropoff, min: 1, now }).meetsThreshold).toBe(true);
    expect(toStationDto(station, { mode: Dropoff, min: 2, now }).meetsThreshold).toBe(false);
  });

  it('marks closed or silent stations as not meeting the threshold', () => {
    const now = FIXTURE_NOW;
    const notRenting = { ...station, renting: false };
    const silent = { ...station, lastReported: FIXTURE_NOW_SECONDS - 3601 };
    const { Pickup, Dropoff } = StationMode;
    expect(toStationDto(notRenting, { mode: Pickup, min: 1, now }).meetsThreshold).toBe(false);
    expect(toStationDto(notRenting, { mode: Dropoff, min: 1, now }).meetsThreshold).toBe(true);
    expect(toStationDto(silent, { mode: Pickup, min: 1, now }).meetsThreshold).toBe(false);
  });
});

describe('toSnapshotMeta', () => {
  const snapshot = makeSnapshot([station], new Date('2026-10-14T15:02:07.311Z'));
  const at = (seconds: number) => new Date(snapshot.fetchedAt.getTime() + seconds * 1000);

  it('reports fetch time and age', () => {
    const meta = toSnapshotMeta(snapshot.fetchedAt, at(41.9));
    expect(meta).toEqual({ fetchedAt: '2026-10-14T15:02:07.311Z', ageSeconds: 41, stale: false });
    expect(SnapshotMetaSchema.parse(meta)).toEqual(meta);
  });

  it('is stale only above 600 seconds', () => {
    expect(toSnapshotMeta(snapshot.fetchedAt, at(600)).stale).toBe(false);
    expect(toSnapshotMeta(snapshot.fetchedAt, at(601)).stale).toBe(true);
  });
});
