import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { recheckStation } from '@/services/trip/stationRecheck';
import { NoticeKind, TripPhase } from '@/types/trip/tripTypes';
import { reduceTrip, startTrip } from '@/utils/trip/tripMachine';
import { StationMode } from '@chidock/shared/mobile';
import { api, OHIO_STREET_BEACH } from '../../e2e/stubs';
import { DROPOFF_AT, fromMyLocation, LOOP, NAVY_PIER, PICKUP_AT } from '../fixtures/trip';

const mobile = path.resolve(__dirname, '../..');
const CLIENT = 'src/services/api/client.ts';
const APP_CHECK = 'src/services/app-check/appCheck.ts';

/** Asks a real Metro config which file a bundle gets for a module in src/. */
function bundled(file: string, config: string) {
  const script = `
    const { resolver } = require(process.argv[2]);
    const filePath = require('node:path').resolve(process.argv[1]);
    const resolveRequest = () => ({ type: 'sourceFile', filePath });
    const context = { originModulePath: filePath, resolveRequest };
    console.log(resolver.resolveRequest(context, '@/module', 'ios').filePath);
  `;
  const { stdout } = spawnSync(process.execPath, ['-e', script, file, config], {
    cwd: mobile,
    encoding: 'utf8',
  });
  return path.relative(mobile, stdout.trim().split('\n').at(-1) ?? '');
}

test.each([CLIENT, APP_CHECK])('only the end-to-end config replaces %s', (file) => {
  expect(bundled(file, './metro.config.js')).toBe(file);
  expect(bundled(file, './e2e/metro.config.js')).toBe('e2e/stubs.ts');
});

test('the end-to-end config keeps the rest of the app', () => {
  const file = 'src/utils/trip/tripMachine.ts';
  expect(bundled(file, './e2e/metro.config.js')).toBe(file);
});

const START = 'steps/start-trip.yaml';

test.each([
  [START, [LOOP]],
  ['full-ride.yaml', [PICKUP_AT, DROPOFF_AT, NAVY_PIER]],
  ['reopen-during-ride.yaml', [PICKUP_AT]],
  ['end-trip-early.yaml', []],
  ['dropoff-fills-up.yaml', [PICKUP_AT, DROPOFF_AT]],
])('%s stops at the places the stubs return', (file, expected) => {
  const flow = fs.readFileSync(path.join(mobile, '.maestro', file), 'utf8');
  const stops = [...flow.matchAll(/latitude: (\S+)\n\s+longitude: (\S+)/g)].map(([, lat, lng]) => ({
    lat: Number(lat),
    lng: Number(lng),
  }));
  expect(stops).toEqual(expected);
});

async function dropoffAfterPickup(destination: { lat: number; lng: number }) {
  const plan = { minBikes: 1, minDocks: 1 };
  const trip = await api.trip({ from: LOOP, to: destination, ...plan });
  const request = {
    ...fromMyLocation(),
    destination: { label: 'Destination', detail: null, ...destination },
  };
  const started = startTrip({ trip, plannedAt: new Date(0), ...plan }, request, 0);
  if (!started) throw new Error('The stubbed trip has no ride');
  const riding = { ...started.trip, phase: TripPhase.Ride };
  const event = await recheckStation(riding, StationMode.Dropoff, false, {
    api,
    position: PICKUP_AT,
    now: () => 0,
  });
  return { planned: riding.dropoff, ...reduceTrip(riding, event) };
}

test('the planned dropoff keeps its room on the way to Navy Pier', async () => {
  const { planned, trip } = await dropoffAfterPickup(NAVY_PIER);

  expect(trip.dropoff.id).toBe(planned.id);
  expect(trip.notice).toBeNull();
});

test('the planned dropoff fills up on the way to Ohio Street Beach', async () => {
  const { planned, trip } = await dropoffAfterPickup(OHIO_STREET_BEACH);

  expect(planned.docks).toBeGreaterThan(0);
  expect(trip.notice?.kind).toBe(NoticeKind.StationChanged);
  expect(trip.dropoff).toMatchObject({ name: 'Wells St & Hubbard St', ...DROPOFF_AT });
});
