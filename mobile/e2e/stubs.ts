// The metro.config.js beside this file puts it in place of the API client and App Check.
import type { ApiClient } from '@/services/api/client';
import type * as appCheck from '@/services/app-check/appCheck';
import { StationMode } from '@chidock/shared/mobile';
import {
  dropoffStation,
  leg,
  LOOP,
  NAVY_PIER,
  okTrip,
  PICKUP_AT,
  pickupStation,
  SNAPSHOT,
} from '../test/fixtures/trip';

/** The planned dropoff for this destination has room at first and is full when rechecked. */
export const OHIO_STREET_BEACH = { lat: 41.8932, lng: -87.6136 };
const FILLS_UP_AT = { lat: 41.8926, lng: -87.6173 };
const fillsUp = dropoffStation({
  id: 'fills-up-1',
  name: 'McClurg Ct & Ohio St',
  ...FILLS_UP_AT,
});
const fillsUpTrip = okTrip({
  dropoff: fillsUp,
  legs: [
    leg('walk', LOOP, PICKUP_AT, 210, 180),
    leg('ride', PICKUP_AT, FILLS_UP_AT, 2600, 600),
    leg('walk', FILLS_UP_AT, OHIO_STREET_BEACH, 320, 240),
  ],
});

const pickup = pickupStation();
const dropoff = dropoffStation();
const rechecked = [
  { ...pickup, meetsThreshold: true },
  { ...dropoff, meetsThreshold: true },
  { ...fillsUp, docks: 0, meetsThreshold: false },
];

const places = [
  { id: 'I-NAVY-PIER', name: 'Navy Pier', address: null, ...NAVY_PIER },
  { id: 'I-OHIO-BEACH', name: 'Ohio Street Beach', address: null, ...OHIO_STREET_BEACH },
];

const address = { id: null, name: '600 E Grand Ave', address: null, ...NAVY_PIER };

export const api: ApiClient = {
  trip: async ({ to }) => (to.lat === OHIO_STREET_BEACH.lat ? fillsUpTrip : okTrip()),
  nearbyStations: async ({ mode }) => ({
    stations: mode === StationMode.Pickup ? [pickup, dropoff] : [dropoff, pickup],
    snapshot: SNAPSHOT,
  }),
  station: async (id) => {
    const station = rechecked.find((candidate) => candidate.id === id);
    if (!station) throw new Error('Unknown stub station');
    return { station, snapshot: SNAPSHOT };
  },
  searchPlaces: async ({ query }) => (/^\d/.test(query) ? [address] : places),
  lookupPlaces: async (ids) => places.filter(({ id }) => ids.includes(id)),
  // Short enough that the app switches stations without asking.
  directions: async ({ from, to, mode }) => leg(mode, from, to, 400, 300),
};

export const initAppCheck: typeof appCheck.initAppCheck = async () => {};
export const getAppCheckToken: typeof appCheck.getAppCheckToken = async () => 'stub';
