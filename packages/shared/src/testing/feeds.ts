import { deepFreeze } from './freeze.js';
import { FIXTURE_NOW_SECONDS } from './time.js';

// Raw GBFS 2.3 payloads shaped like Divvy's live feeds (docs/DIVVY_API.md). Frozen: clone before
// editing, for example with structuredClone().
//
// Coverage:
// - 1945195957167804800: classic sample from docs/DIVVY_API.md, fresh.
// - 2213470262787437820: lightweight "Public Rack" sample; last report months old.
// - a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c: UUID station ID.
// - 1448642188027369086: closed (not renting, not returning) but fresh.
// - 1594046383808335100: every optional field missing in both feeds.
// - 1673851289893240864: bikes + docks (40) below capacity (47).
// - 1817432018476089798: station_information only (unmatched).
// - 1563139088286589020: station_status only (unmatched).
// - 1574435183219330958: invalid status record (num_bikes_available: -1).

const RENTAL_URIS = {
  android: 'https://chi.lft.to/lastmile_qr_scan',
  ios: 'https://chi.lft.to/lastmile_qr_scan',
};

const FRESH_REPORT = FIXTURE_NOW_SECONDS - 83;

export const sampleStationInformationFeed = deepFreeze({
  last_updated: FIXTURE_NOW_SECONDS - 25,
  ttl: 60,
  version: '2.3',
  data: {
    stations: [
      {
        station_id: '1945195957167804800',
        name: 'Knox Ave & Marquette Ave',
        short_name: 'CHI01847',
        lon: -87.73774,
        lat: 41.77114,
        capacity: 7,
        rental_uris: RENTAL_URIS,
        is_charging: false,
      },
      {
        station_id: '2213470262787437820',
        name: 'Public Rack - Halsted St Metra Station',
        address: '1530 S Halsted St, Chicago, IL 60607, United States',
        lon: -87.64683102,
        lat: 41.86043539,
        capacity: 4,
        rental_uris: RENTAL_URIS,
      },
      {
        station_id: 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c',
        name: 'State St & Randolph St',
        short_name: 'TA1305000029',
        lon: -87.62783,
        lat: 41.88462,
        capacity: 27,
        rental_uris: RENTAL_URIS,
        is_charging: false,
      },
      {
        station_id: '1448642188027369086',
        name: 'Clark St & Elm St',
        short_name: 'TA1307000039',
        lon: -87.63128,
        lat: 41.902973,
        capacity: 19,
        rental_uris: RENTAL_URIS,
        is_charging: false,
      },
      {
        station_id: '1594046383808335100',
        name: 'Wells St & Concord Ln',
        lon: -87.634656,
        lat: 41.912133,
        capacity: 23,
      },
      {
        station_id: '1673851289893240864',
        name: 'Canal St & Adams St',
        short_name: '13011',
        region_id: '1',
        lon: -87.639904,
        lat: 41.879255,
        capacity: 47,
        rental_uris: RENTAL_URIS,
        is_charging: false,
      },
      {
        station_id: '1817432018476089798',
        name: 'Michigan Ave & Washington St',
        short_name: '13001',
        lon: -87.624084,
        lat: 41.883984,
        capacity: 43,
        rental_uris: RENTAL_URIS,
        is_charging: false,
      },
    ],
  },
});

export const sampleStationStatusFeed = deepFreeze({
  last_updated: FIXTURE_NOW_SECONDS - 20,
  ttl: 60,
  version: '2.3',
  data: {
    stations: [
      {
        station_id: '1945195957167804800',
        num_bikes_available: 2,
        num_bikes_disabled: 1,
        num_docks_available: 4,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 2 },
          { vehicle_type_id: '2', count: 0 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 0,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
      {
        station_id: '2213470262787437820',
        num_bikes_available: 0,
        num_bikes_disabled: 0,
        num_docks_available: 4,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: 1777667705,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 0 },
          { vehicle_type_id: '2', count: 0 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 0,
        num_scooters_available: 0,
      },
      {
        station_id: 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c',
        num_bikes_available: 12,
        num_bikes_disabled: 0,
        num_docks_available: 15,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT - 40,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 7 },
          { vehicle_type_id: '2', count: 5 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 5,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
      {
        station_id: '1448642188027369086',
        num_bikes_available: 3,
        num_bikes_disabled: 0,
        num_docks_available: 16,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 0,
        is_returning: 0,
        last_reported: FRESH_REPORT - 100,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 3 },
          { vehicle_type_id: '2', count: 0 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 0,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
      {
        station_id: '1594046383808335100',
        num_bikes_available: 6,
        num_bikes_disabled: 0,
        num_docks_available: 17,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT - 15,
        num_ebikes_available: 2,
      },
      {
        station_id: '1673851289893240864',
        num_bikes_available: 10,
        num_bikes_disabled: 3,
        num_docks_available: 30,
        num_docks_disabled: 1,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT - 5,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 6 },
          { vehicle_type_id: '2', count: 4 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 4,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
      {
        station_id: '1563139088286589020',
        num_bikes_available: 1,
        num_bikes_disabled: 0,
        num_docks_available: 10,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT - 60,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 0 },
          { vehicle_type_id: '2', count: 1 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 1,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
      {
        station_id: '1574435183219330958',
        num_bikes_available: -1,
        num_bikes_disabled: 0,
        num_docks_available: 9,
        num_docks_disabled: 0,
        is_installed: 1,
        is_renting: 1,
        is_returning: 1,
        last_reported: FRESH_REPORT - 30,
        vehicle_types_available: [
          { vehicle_type_id: '1', count: 0 },
          { vehicle_type_id: '2', count: 0 },
          { vehicle_type_id: '3', count: 0 },
        ],
        num_ebikes_available: 0,
        num_scooters_available: 0,
        num_scooters_unavailable: 0,
      },
    ],
  },
});
