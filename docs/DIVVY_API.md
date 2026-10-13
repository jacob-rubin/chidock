# ChiDock — Divvy API

The Divvy APIs ChiDock calls, with live-verified requests and responses. Companion to [ARCHITECTURE.md](ARCHITECTURE.md) and [PRODUCT_SPEC.md](PRODUCT_SPEC.md).

ChiDock uses exactly two Divvy endpoints, both GBFS (General Bikeshare Feed Specification) station feeds. Only the **station refresh job** calls them (every minute, from Cloud Run). The API service and the app never call Divvy; Divvy is never on the request path.

- Public `GET` endpoints: no authentication, API key, query parameters, or request body.
- Feed version: GBFS `1.1`, hosted by Lyft (Divvy's operator) for the Chicago system (`chi`).
- Payloads below were captured on **2026-10-13 around 00:39 UTC** (2,074 stations). Values drift; field names and types are what matter.

## 1. Discovery

```
GET https://gbfs.divvybikes.com/gbfs/gbfs.json
```

Returns, per language (`en`, `fr`, `es`), the list of available feeds:

```json
{
  "data": {
    "en": {
      "feeds": [
        { "name": "station_information", "url": "https://gbfs.lyft.com/gbfs/1.1/chi/en/station_information.json" },
        { "name": "station_status",      "url": "https://gbfs.lyft.com/gbfs/1.1/chi/en/station_status.json" }
      ]
    }
  }
}
```

(Trimmed: the real response lists 12 feeds per language, including `ebikes_at_stations`, `free_bike_status`, `system_pricing_plans`, and others ChiDock v1 does not use.)

ChiDock calls the `en` feed URLs directly (section 2 and 3); discovery is documented for reference and for re-resolving the URLs if they ever move.

## 2. `station_information`: static station data

**Request**

```
GET https://gbfs.lyft.com/gbfs/1.1/chi/en/station_information.json
```

No headers required. Observed response: `200`, `content-type: application/json`, about 1.1 MB, served from S3 behind CloudFront.

**Response envelope** (the same shape for both feeds)

| Field | Type | Meaning |
| --- | --- | --- |
| `last_updated` | integer | Unix seconds when the feed was generated |
| `ttl` | integer | Seconds before the feed should be re-fetched; always `60` |
| `version` | string | GBFS version; `"1.1"` |
| `data.stations` | array | One object per station (2,074 observed) |

**Station fields**

| Field | Type | Present | Meaning | ChiDock uses |
| --- | --- | --- | --- | --- |
| `station_id` | string | always | Unique station key (see quirks below) | **Yes** (join key) |
| `name` | string | always | Display name | **Yes** |
| `lat` | number | always | Latitude | **Yes** |
| `lon` | number | always | Longitude | **Yes** |
| `capacity` | integer | always | Total docks | **Yes** |
| `short_name` | string | 1,172 of 2,074 | Short code, e.g. `CHI01847` | No |
| `address` | string | 902 of 2,074 | Street address (lightweight stations only) | No |
| `region_id` | string | 27 of 2,074 | Region (e.g. `"35"` for Evanston) | No |
| `rental_uris` | object | always | `android` / `ios` deep links to the Lyft app (`https://chi.lft.to/lastmile_qr_scan`) | No |
| `rental_methods` | string[] | 1,172 of 2,074 | e.g. `KEY`, `CREDITCARD`, `TRANSITCARD` | No |
| `has_kiosk` | boolean | always | Whether the station has a kiosk | No |
| `station_type` | string | always | `classic` (1,172) or `lightweight` (902) | No |
| `external_id` | string | always | Equals `station_id` in the sample | No |
| `electric_bike_surcharge_waiver` | boolean | always | E-bike surcharge waiver flag | No |
| `eightd_station_services` | array | always | Legacy 8D services; empty | No |
| `eightd_has_key_dispenser` | boolean | always | Legacy 8D key dispenser flag | No |

**Sample: classic station**

```json
{
  "station_id": "1945195957167804800",
  "name": "Knox Ave & Marquette Ave",
  "short_name": "CHI01847",
  "lon": -87.73774,
  "lat": 41.77114,
  "capacity": 7,
  "rental_uris": {
    "android": "https://chi.lft.to/lastmile_qr_scan",
    "ios": "https://chi.lft.to/lastmile_qr_scan"
  },
  "rental_methods": ["KEY", "CREDITCARD", "TRANSITCARD"],
  "has_kiosk": false,
  "station_type": "classic",
  "external_id": "1945195957167804800",
  "electric_bike_surcharge_waiver": false,
  "eightd_station_services": [],
  "eightd_has_key_dispenser": false
}
```

**Sample: lightweight ("Public Rack") station**: has `address`, no `short_name` or `rental_methods`.

```json
{
  "station_id": "2213470262787437820",
  "name": "Public Rack - Halsted St Metra Station",
  "address": "1530 S Halsted St, Chicago, IL 60607, United States",
  "lon": -87.64683102,
  "lat": 41.86043539,
  "capacity": 4,
  "rental_uris": {
    "android": "https://chi.lft.to/lastmile_qr_scan",
    "ios": "https://chi.lft.to/lastmile_qr_scan"
  },
  "has_kiosk": false,
  "station_type": "lightweight",
  "external_id": "2213470262787437820",
  "electric_bike_surcharge_waiver": false,
  "eightd_station_services": [],
  "eightd_has_key_dispenser": false
}
```

## 3. `station_status`: live availability

**Request**

```
GET https://gbfs.lyft.com/gbfs/1.1/chi/en/station_status.json
```

No headers required. Observed response: `200`, `content-type: application/json`, about 0.76 MB. Envelope identical to section 2 (`last_updated`, `ttl: 60`, `version: "1.1"`, `data.stations`).

**Station fields**

| Field | Type | Present | Meaning | ChiDock uses |
| --- | --- | --- | --- | --- |
| `station_id` | string | always | Matches `station_information` | **Yes** (join key) |
| `num_bikes_available` | integer | always | Rentable bikes, **including** e-bikes | **Yes** |
| `num_ebikes_available` | integer | always | Rentable e-bikes (never exceeds `num_bikes_available`) | **Yes** |
| `num_docks_available` | integer | always | Open docks | **Yes** |
| `is_renting` | integer | always | `1` if bikes can be rented, else `0` (**not** a boolean) | **Yes** |
| `is_returning` | integer | always | `1` if bikes can be returned, else `0` (**not** a boolean) | **Yes** |
| `last_reported` | integer | always | Unix seconds of the station's last report | **Yes** |
| `num_bikes_disabled` | integer | always | Broken or unavailable bikes | No |
| `num_docks_disabled` | integer | always | Broken or unavailable docks | No |
| `is_installed` | integer | always | `1` if installed (all observed are `1`) | No |
| `legacy_id` | string | always | Older ID; differs from `station_id` for 654 stations | No |
| `num_scooters_available` | integer | 1,599 of 2,074 | Scooters (none in practice) | No |
| `num_scooters_unavailable` | integer | 1,297 of 2,074 | Scooters (none in practice) | No |
| `eightd_has_available_keys` | boolean | always | Legacy 8D flag | No |

**Sample: classic station with a recent report**

```json
{
  "station_id": "1945195957167804800",
  "num_bikes_available": 2,
  "num_bikes_disabled": 1,
  "num_docks_available": 4,
  "num_docks_disabled": 0,
  "is_installed": 1,
  "is_renting": 1,
  "is_returning": 1,
  "last_reported": 1791851617,
  "legacy_id": "1945195957167804800",
  "num_ebikes_available": 0,
  "num_scooters_available": 0,
  "num_scooters_unavailable": 0,
  "eightd_has_available_keys": false
}
```

**Sample: lightweight station.** Note the old `last_reported` (2026-05-01) and the missing `num_scooters_unavailable`.

```json
{
  "station_id": "2213470262787437820",
  "num_bikes_available": 0,
  "num_bikes_disabled": 0,
  "num_docks_available": 4,
  "num_docks_disabled": 0,
  "is_installed": 1,
  "is_renting": 1,
  "is_returning": 1,
  "last_reported": 1777667705,
  "legacy_id": "2213470262787437820",
  "num_ebikes_available": 0,
  "num_scooters_available": 0,
  "eightd_has_available_keys": false
}
```

## 4. How the refresh job uses them

Each run fetches both feeds, joins them by `station_id`, and writes one compact record per station to `stations/latest` (and a timestamped copy to `snapshots/*`). See [ARCHITECTURE.md](ARCHITECTURE.md) §4 and §6.

| Compact field (illustrative names) | Source |
| --- | --- |
| id | `station_information.station_id` |
| name | `station_information.name` |
| lat, lng | `station_information.lat`, `station_information.lon` |
| capacity | `station_information.capacity` |
| bikes | `station_status.num_bikes_available` (includes e-bikes) |
| ebikes | `station_status.num_ebikes_available` |
| docks | `station_status.num_docks_available` |
| renting, returning | `station_status.is_renting`, `is_returning` (convert 0/1 to booleans) |
| lastReported | `station_status.last_reported` |
| fetchedAt | Job's fetch time, stamped on the whole snapshot |

Observed size: about **313 KB** as compact JSON for all 2,074 stations, comfortably under Firestore's 1 MiB document limit. The job's size check still applies.

## 5. Observed data quirks

- **IDs.** `station_id` and `legacy_id` are the same in the sample records, but `legacy_id` differs for 654 stations. Always join and key on `station_id`. Both feeds contain the same 2,074 IDs, with no orphans. Two formats occur: 19-digit numeric strings (1,412: 510 classic, 902 lightweight) and 36-character UUIDs (662, all classic).
- **Lightweight stations are never fresh.** All 902 lightweight "Public Rack" stations had a `last_reported` older than 60 minutes (the sample above is about 5 months old), so ChiDock's 60-minute freshness rule excludes them from pickup and dropoff automatically. No special-casing needed; do not "fix" this by relaxing the rule.
- **Stale classic stations.** 8 classic stations (all closed) were also older than 60 minutes. Overall, 910 of 2,074 stations were stale and 1,159 classic stations were fresh and open.
- **Closed stations.** 15 stations had `is_renting = 0` and `is_returning = 0`. The 60-minute rule alone would not exclude all of these (5 were fresh), so the renting/returning check is required.
- **Counts vs. capacity.** Bikes, docks, and their disabled counts sum to `capacity` for 1,539 stations. For the rest the sum is lower, since some bikes and docks are unaccounted for. Do not assume `bikes + docks = capacity`.
- **E-bikes are a subset.** `num_ebikes_available <= num_bikes_available` for every station. The "at least N bikes" threshold counts the `num_bikes_available` total, per the product spec.
- **Optional fields.** `short_name`, `address`, `region_id`, `rental_methods`, `num_scooters_available`, and `num_scooters_unavailable` are missing on some stations. Treat them as nullable. ChiDock's compact record does not use them.
- **Cadence.** Both feeds report `ttl: 60` and are regenerated about once a minute (`last_updated` and the `last-modified` header matched to within seconds), which matches the 1-minute refresh schedule. Polling faster gains nothing.
- **Freshness.** `last_reported` is per station, so the feed's `last_updated` does not mean every station is current. Evaluate staleness per station.

## 6. Failure behavior

The job treats any of these as a failed run, leaving the previous `stations/latest` untouched ([ARCHITECTURE.md](ARCHITECTURE.md) §4):

- A non-200 response or network error on either feed.
- A body that is not valid JSON.
- A missing or non-array `data.stations`.

## 7. Re-verify

```sh
curl -s https://gbfs.lyft.com/gbfs/1.1/chi/en/station_status.json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['ttl'], d['version'], len(d['data']['stations'])); print(json.dumps(d['data']['stations'][0], indent=1))"
```

Swap `station_status` for `station_information` to check the other feed.
