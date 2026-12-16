# ChiDock — Divvy API

The Divvy APIs ChiDock calls, with live-verified requests and responses. Companion to [ARCHITECTURE.md](ARCHITECTURE.md) and [PRODUCT_SPEC.md](PRODUCT_SPEC.md).

ChiDock uses exactly two Divvy endpoints, both GBFS (General Bikeshare Feed Specification) station feeds. Only the **station refresh service** calls them (every minute in prod and every five minutes in dev, from Cloud Run). The API service and the app never call Divvy; Divvy is never on the request path.

- Public `GET` endpoints: no authentication, API key, query parameters, or request body.
- Feed version: GBFS **`2.3`**, hosted by Lyft (Divvy's operator) for the Chicago system (`chi`). This is the newest version Divvy publishes, and the only one ChiDock accepts ([TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) TD-21). The shared parsers reject any feed whose `version` is not exactly `"2.3"`.
- Payloads below were captured on **2026-10-17 around 01:35 UTC** (2,074 stations). Values drift; field names and types are what matter.

## 1. Versions and discovery

Divvy publishes two GBFS versions. Its version list (`gbfs_versions`):

```
GET https://gbfs.lyft.com/gbfs/1.1/chi/gbfs_versions.json
```

```json
{
  "data": {
    "versions": [
      { "version": "v1.1", "url": "https://gbfs.lyft.com/gbfs/1.1/chi/gbfs.json" },
      { "version": "v2.3", "url": "https://gbfs.lyft.com/gbfs/2.3/chi/gbfs.json" }
    ]
  },
  "last_updated": 1792200795,
  "ttl": 60,
  "version": "1.1"
}
```

GBFS 3.x is not published: `https://gbfs.lyft.com/gbfs/3.0/chi/gbfs.json` (and `2.2`, `3.1-RC`) return `403`.

Discovery for 2.3:

```
GET https://gbfs.lyft.com/gbfs/2.3/chi/gbfs.json
```

Returns, per language (`en`, `fr`, `es`), the list of available feeds:

```json
{
  "data": {
    "en": {
      "feeds": [
        { "name": "station_information", "url": "https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json" },
        { "name": "station_status",      "url": "https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json" }
      ]
    }
  },
  "ttl": 60,
  "version": "2.3"
}
```

(Trimmed: the real response lists 12 feeds per language, including `system_information`, `free_bike_status`, `system_pricing_plans`, `vehicle_types`, and others ChiDock v1 does not use.)

**Do not use `https://gbfs.divvybikes.com/gbfs/gbfs.json`.** That Divvy-branded discovery URL still points at the 1.1 feeds.

ChiDock calls the `en` feed URLs directly (sections 2 and 3); discovery is documented for reference and for re-resolving the URLs if they ever move.

## 2. `station_information`: static station data

**Request**

```
GET https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json
```

No headers required. Observed response: `200`, `content-type: application/json`, about 680 KB, served from S3 behind CloudFront.

**Response envelope** (the same shape for both feeds)

| Field | Type | Meaning |
| --- | --- | --- |
| `last_updated` | integer | Unix seconds when the feed was generated |
| `ttl` | integer | Seconds before the feed should be re-fetched; always `60` |
| `version` | string | GBFS version; must be `"2.3"` |
| `data.stations` | array | One object per station (2,074 observed) |

**Station fields**

| Field | Type | Present | Meaning | ChiDock uses |
| --- | --- | --- | --- | --- |
| `station_id` | string | always | Unique station key (see quirks below) | **Yes** (join key) |
| `name` | string | always | Display name | **Yes** |
| `lat` | number | always | Latitude | **Yes** |
| `lon` | number | always | Longitude | **Yes** |
| `capacity` | integer | always | Total docks | **Yes** |
| `short_name` | string | 1,172 of 2,074 | Short code, e.g. `CHI01847` (classic stations only) | No |
| `address` | string | 902 of 2,074 | Street address (lightweight stations only) | No |
| `region_id` | string | 27 of 2,074 | Region (e.g. `"35"` for Evanston) | No |
| `rental_uris` | object | always | `android` / `ios` deep links to the Lyft app (`https://chi.lft.to/lastmile_qr_scan`) | No |
| `is_charging` | boolean | 1,172 of 2,074 | Whether the station charges e-bikes (classic stations only) | No |

The 1.1-only fields `rental_methods`, `has_kiosk`, `station_type`, `external_id`, `electric_bike_surcharge_waiver`, and `eightd_*` are not in 2.3.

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
  "is_charging": false
}
```

**Sample: lightweight ("Public Rack") station**: has `address`, no `short_name` or `is_charging`.

```json
{
  "station_id": "1806749752967643708",
  "name": "Public Rack - Northwest Hwy & Overhill Ave",
  "address": "7158 N Osceola Ave, Chicago, IL 60631, United States",
  "lon": -87.8126378,
  "lat": 42.0114922,
  "capacity": 3,
  "rental_uris": {
    "android": "https://chi.lft.to/lastmile_qr_scan",
    "ios": "https://chi.lft.to/lastmile_qr_scan"
  }
}
```

## 3. `station_status`: live availability

**Request**

```
GET https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json
```

No headers required. Observed response: `200`, `content-type: application/json`, about 0.87 MB. Envelope identical to section 2 (`last_updated`, `ttl: 60`, `version: "2.3"`, `data.stations`).

**Station fields**

| Field | Type | Present | Meaning | ChiDock uses |
| --- | --- | --- | --- | --- |
| `station_id` | string | always | Matches `station_information` | **Yes** (join key) |
| `num_bikes_available` | integer | always | Rentable bikes, **including** e-bikes and **excluding** scooters | **Yes** |
| `num_ebikes_available` | integer | always | Rentable e-bikes (never exceeds `num_bikes_available`); a Lyft extension, not part of the 2.3 spec | **Yes** |
| `num_docks_available` | integer | always | Open docks | **Yes** |
| `is_renting` | integer | always | `1` if bikes can be rented, else `0` (**not** a boolean, although the 2.3 spec says boolean) | **Yes** |
| `is_returning` | integer | always | `1` if bikes can be returned, else `0` (**not** a boolean) | **Yes** |
| `last_reported` | integer | always | Unix seconds of the station's last report | **Yes** |
| `vehicle_types_available` | array | always | `{ vehicle_type_id, count }` per vehicle type (see below) | No |
| `num_bikes_disabled` | integer | always | Broken or unavailable bikes | No |
| `num_docks_disabled` | integer | always | Broken or unavailable docks | No |
| `is_installed` | integer | always | `1` if installed, else `0` | No |
| `num_scooters_available` | integer | 1,601 of 2,074 | Rentable scooters | No |
| `num_scooters_unavailable` | integer | 1,293 of 2,074 | Unavailable scooters | No |

The 1.1-only fields `legacy_id` and `eightd_has_available_keys` are not in 2.3.

**Vehicle types** (from `https://gbfs.lyft.com/gbfs/2.3/chi/en/vehicle_types.json`): `"1"` classic bicycle (human), `"2"` e-bike (`electric_assist` bicycle), `"3"` scooter. ChiDock does **not** use `vehicle_types_available`: it disagreed with `num_ebikes_available` on 9 stations in the capture, and some stations omit the scooter entry. Bike and e-bike counts come from `num_bikes_available` and `num_ebikes_available`.

**Sample: classic station with a recent report**

```json
{
  "station_id": "1945195957167804800",
  "num_bikes_available": 2,
  "num_bikes_disabled": 0,
  "num_docks_available": 5,
  "num_docks_disabled": 0,
  "is_installed": 1,
  "is_renting": 1,
  "is_returning": 1,
  "last_reported": 1792200536,
  "vehicle_types_available": [
    { "vehicle_type_id": "1", "count": 2 },
    { "vehicle_type_id": "2", "count": 0 }
  ],
  "num_ebikes_available": 0,
  "num_scooters_available": 0,
  "num_scooters_unavailable": 0
}
```

**Sample: lightweight station.** Note the old `last_reported` (2025-06-13) and the missing scooter fields.

```json
{
  "station_id": "1806749752967643708",
  "num_bikes_available": 0,
  "num_bikes_disabled": 0,
  "num_docks_available": 3,
  "num_docks_disabled": 0,
  "is_installed": 1,
  "is_renting": 1,
  "is_returning": 1,
  "last_reported": 1749811630,
  "vehicle_types_available": [
    { "vehicle_type_id": "1", "count": 0 },
    { "vehicle_type_id": "2", "count": 0 }
  ],
  "num_ebikes_available": 0
}
```

## 4. How the refresh service uses them

Each run fetches both feeds, joins them by `station_id`, and writes one compact record per station to `stations/latest` (and a timestamped copy to `snapshots/*`). See [ARCHITECTURE.md](ARCHITECTURE.md) §4 and §6.

| Compact field (illustrative names) | Source |
| --- | --- |
| id | `station_information.station_id` |
| name | `station_information.name` |
| lat, lng | `station_information.lat`, `station_information.lon` |
| capacity | `station_information.capacity` |
| bikes | `station_status.num_bikes_available` (includes e-bikes, excludes scooters) |
| ebikes | `station_status.num_ebikes_available` |
| docks | `station_status.num_docks_available` |
| renting, returning | `station_status.is_renting`, `is_returning` (convert 0/1 to booleans) |
| lastReported | `station_status.last_reported` |
| fetchedAt | The service's fetch time, stamped on the whole snapshot |

Observed size: **436,607 bytes** (about 437 KB) for all 2,074 stations in the capture. The refresh service writes these records in one batch to PostgreSQL.

## 5. Observed data quirks

- **IDs.** Always join and key on `station_id`. Both feeds contain the same 2,074 IDs, with no orphans, and they are the same IDs the 1.1 feeds use. Two formats occur: 19-digit numeric strings (1,412: 510 classic, 902 lightweight) and 36-character UUIDs (662, all classic).
- **Lightweight stations.** 2.3 has no `station_type`. Lightweight "Public Rack" stations are the ones with an `address` and no `short_name` (902 stations; classic stations are the reverse). ChiDock does not need to tell them apart.
- **Lightweight stations are never fresh.** All 902 lightweight stations had a `last_reported` older than 60 minutes (the sample above is about 16 months old), so ChiDock's 60-minute freshness rule excludes them from pickup and dropoff automatically. No special-casing needed; do not "fix" this by relaxing the rule.
- **Stale classic stations.** 9 classic stations (all closed) were also older than 60 minutes. Overall, 911 of 2,074 stations were stale and 1,156 classic stations were fresh and open.
- **Closed stations.** 18 stations had `is_renting = 0` and `is_returning = 0`. The 60-minute rule alone would not exclude all of these (7 were fresh), so the renting/returning check is required.
- **Counts vs. capacity.** Bikes, docks, and their disabled counts sum to `capacity` for 1,520 stations. For the rest the sum is lower, since some bikes and docks are unaccounted for. Do not assume `bikes + docks = capacity`.
- **E-bikes are a subset; scooters are not.** `num_ebikes_available <= num_bikes_available` for every station. `num_bikes_available` does not count scooters (unlike the 2.3 spec, where it counts all vehicles). The "at least N bikes" threshold counts the `num_bikes_available` total, per the product spec.
- **Flags are integers.** `is_renting`, `is_returning`, and `is_installed` are `0`/`1` in 2.3 too. The parsers accept both integers and booleans.
- **Optional fields.** `short_name`, `address`, `region_id`, `is_charging`, `num_scooters_available`, and `num_scooters_unavailable` are missing on some stations. Treat them as nullable. ChiDock's compact record does not use them.
- **Cadence.** Both feeds report `ttl: 60` and are regenerated about once a minute (`last_updated` and the `last-modified` header matched to within seconds), which matches the 1-minute refresh schedule. Polling faster gains nothing.
- **Freshness.** `last_reported` is per station, so the feed's `last_updated` does not mean every station is current. Evaluate staleness per station.

## 6. Failure behavior

The job treats any of these as a failed run, leaving the previous `stations/latest` untouched ([ARCHITECTURE.md](ARCHITECTURE.md) §4):

- A non-200 response or network error on either feed.
- A body that is not valid JSON.
- A missing or non-array `data.stations`.
- A `version` other than `"2.3"` (for example, a 1.1 URL configured by mistake).

## 7. Re-verify

```sh
curl -s https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['ttl'], d['version'], len(d['data']['stations'])); print(json.dumps(d['data']['stations'][0], indent=1))"
```

Swap `station_status` for `station_information` to check the other feed. To check whether Divvy has published a newer version, read `https://gbfs.lyft.com/gbfs/2.3/chi/en/gbfs_versions.json` (same list as section 1). Adopting a newer version is a new decision (TD-21), not a URL swap: the parsers reject it until `SUPPORTED_GBFS_VERSION` changes.
