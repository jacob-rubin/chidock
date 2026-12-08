# ChiDock — Database Spec

Dec 5, 2026 · @Jacob

ChiDock stores station data in Cloud SQL for PostgreSQL with PostGIS: a `snapshots` table with each station's latest state, and a `history` table that gets a row only when a station changes and is kept permanently for now.

&#91;embedded content: data flow · refresh job, API service, two tables\]

Only the refresh job writes, and it appends to `history` only for stations that changed; the API service reads nothing but `snapshots`.

## Schema

Two tables: `snapshots` has exactly one row per station, and `history` has one row per station per change.

**snapshots**: each station's latest state, overwritten every run.

| Column | Type | Notes |
| --- | --- | --- |
| `station_id` | text, primary key | GBFS station ID |
| `name` | text | From `station_information` |
| `location` | geography(Point, 4326) | The only coordinate column; GiST-indexed |
| `bikes` | integer | All available bikes, e-bikes included |
| `ebikes` | integer | Available e-bikes (a subset of `bikes`) |
| `docks` | integer | Open docks |
| `is_renting` | boolean | Station allows pickups |
| `is_returning` | boolean | Station allows dropoffs |
| `last_reported` | timestamptz | When the station last reported to Divvy |
| `fetched_at` | timestamptz | When the refresh job fetched this row |

**history**: an append-only log of changes, kept permanently for now.

| Column | Type | Notes |
| --- | --- | --- |
| `station_id` | text | Part of the primary key |
| `fetched_at` | timestamptz | Part of the primary key; when the change was seen |
| `bikes`, `ebikes`, `docks` | integer | Counts after the change |
| `is_renting`, `is_returning` | boolean | Flags after the change |

`history` has no foreign key to `snapshots`, so it keeps the rows of a station that leaves the feed.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE snapshots (
  station_id    text PRIMARY KEY,
  name          text NOT NULL,
  location      geography(Point, 4326) NOT NULL,
  bikes         integer NOT NULL,
  ebikes        integer NOT NULL,
  docks         integer NOT NULL,
  is_renting    boolean NOT NULL,
  is_returning  boolean NOT NULL,
  last_reported timestamptz,
  fetched_at    timestamptz NOT NULL
);

CREATE INDEX snapshots_location_idx ON snapshots USING GIST (location);

CREATE TABLE history (
  station_id    text NOT NULL,
  fetched_at    timestamptz NOT NULL,
  bikes         integer NOT NULL,
  ebikes        integer NOT NULL,
  docks         integer NOT NULL,
  is_renting    boolean NOT NULL,
  is_returning  boolean NOT NULL,
  PRIMARY KEY (station_id, fetched_at)
);
```

## Write path

The refresh job (a Cloud Run job that Cloud Scheduler starts every minute) writes both tables in one transaction, so the API never sees a half-applied refresh.

1. Fetch `station_information` and `station_status`, merge them by station ID, and stamp one `fetched_at` for the run. If Divvy fails, the run fails and nothing is written.
2. Load the merged stations into a temporary `incoming` table (or pass them as arrays with `unnest`).
3. `BEGIN`.
4. Append a `history` row for every station that is new or whose tracked columns changed. This must run before the upsert, because it compares against the old `snapshots` rows.
5. Upsert every station into `snapshots`. The `WHERE` guard keeps the newer fetch if two runs ever overlap.
6. `COMMIT`.

```sql
BEGIN;

INSERT INTO history (station_id, fetched_at, bikes, ebikes, docks, is_renting, is_returning)
SELECT i.station_id, i.fetched_at, i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning
FROM incoming i
LEFT JOIN snapshots s USING (station_id)
WHERE s.station_id IS NULL
   OR (i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning)
      IS DISTINCT FROM (s.bikes, s.ebikes, s.docks, s.is_renting, s.is_returning);

INSERT INTO snapshots AS s
  (station_id, name, location, bikes, ebikes, docks, is_renting, is_returning, last_reported, fetched_at)
SELECT station_id, name, ST_MakePoint(lon, lat)::geography,
       bikes, ebikes, docks, is_renting, is_returning, last_reported, fetched_at
FROM incoming
ON CONFLICT (station_id) DO UPDATE SET
  name = EXCLUDED.name, location = EXCLUDED.location,
  bikes = EXCLUDED.bikes, ebikes = EXCLUDED.ebikes, docks = EXCLUDED.docks,
  is_renting = EXCLUDED.is_renting, is_returning = EXCLUDED.is_returning,
  last_reported = EXCLUDED.last_reported, fetched_at = EXCLUDED.fetched_at
WHERE s.fetched_at < EXCLUDED.fetched_at;

COMMIT;
```

The job's task timeout is under 60 seconds with at most one retry, so runs don't pile up. On the first run every station is new, so `history` gets a full baseline.

## Change detection

Only a change to a station's counts or flags adds a `history` row, so a quiet overnight run appends a handful of rows instead of all \~1,900 stations.

| Column | Counts as a change | Why |
| --- | --- | --- |
| `bikes`, `ebikes`, `docks` | Yes | What riders act on |
| `is_renting`, `is_returning` | Yes | Decide whether a station is usable |
| `last_reported` | No | Ticks forward on most runs even when nothing moved; counting it would log every station every minute |
| `fetched_at` | No | Different on every run by definition |
| `name`, `location` | No | Rarely change; `snapshots` always holds the current values |

To see what the backend served at a given minute, take each station's newest `history` row at or before that time:

```sql
SELECT DISTINCT ON (station_id) *
FROM history
WHERE fetched_at <= $1
ORDER BY station_id, fetched_at DESC;
```

## Read path

The API service reads only `snapshots`, and each request returns a few rows (about 1 KB) instead of the whole table.

| Endpoint | Query | Index used |
| --- | --- | --- |
| `/trip` | Nearest pickup stations near the origin, then nearest dropoff stations near the destination | GiST on `location` |
| `/stations/nearby` | Nearest pickup or dropoff stations, by `mode` | GiST on `location` |
| `/stations/{id}` | One station by ID | Primary key |

Nearest usable pickup stations ($1 = lon, $2 = lat, $3 = minimum bikes, $4 = recently-reported cutoff, $5 = how many):

```sql
SELECT station_id, name,
       ST_Y(location::geometry) AS lat,
       ST_X(location::geometry) AS lon,
       bikes, ebikes, docks, last_reported, fetched_at,
       ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters
FROM snapshots
WHERE is_renting
  AND bikes >= $3
  AND last_reported >= $4
ORDER BY location <-> ST_MakePoint($1, $2)::geography
LIMIT $5;
```

Dropoff is the same query with `is_returning AND docks >= $3`. The `<->` ordering walks the GiST index nearest-first, so the database never scans all \~1,900 stations. `ST_X` and `ST_Y` need the `::geometry` cast; X is longitude.

## Access and security

Each Cloud Run service account logs in as its own IAM database user, so there are no database passwords, and neither runtime user can delete anything.

| Database user | Used by | Grants |
| --- | --- | --- |
| API service account | API service | `SELECT` on `snapshots` |
| Refresh job service account | Refresh job | `SELECT, INSERT, UPDATE` on `snapshots`; `INSERT` on `history` |
| Admin (built-in `postgres` user) | Migrations only | Owns the tables |

```sql
-- IAM user names are the service account email without .gserviceaccount.com
GRANT SELECT ON snapshots TO "chidock-api@PROJECT_ID.iam";
GRANT SELECT, INSERT, UPDATE ON snapshots TO "chidock-refresh@PROJECT_ID.iam";
GRANT INSERT ON history TO "chidock-refresh@PROJECT_ID.iam";
```

Both services connect through Cloud Run's built-in Cloud SQL connection with IAM database authentication; each service account needs the Cloud SQL Client and Cloud SQL Instance User roles. The instance has no authorized networks. No runtime user has `UPDATE` or `DELETE` on `history`, which keeps it append-only.

## Infrastructure and cost

The database costs about $10 a month at launch, almost all of it the instance.

| Item | Choice | Monthly (USD) |
| --- | --- | --- |
| Instance | db-f1-micro (shared core, 0.6 GB RAM), Enterprise edition | \~$7.67 |
| Storage | 10 GB SSD, automatic storage increase on | \~$1.70 |
| Backups | Daily automated backups | Under $0.50 while small |
| Network | Traffic to Cloud Run in the same region | $0 |
| Region | `us-central1` (Iowa), same as Cloud Run | — |

Monthly figures are Google's hourly rates × 730 hours ([Cloud SQL pricing](https://cloud.google.com/sql/pricing)). Each extra GB of history adds about $0.17 a month. Automatic storage increase never shrinks the disk, and db-f1-micro isn't covered by the Cloud SQL SLA; the next size up (db-g1-small) is about $26 a month.

## Local development

Locally, the backend runs against the `postgis/postgis` Docker image, pinned to the same PostgreSQL major version as the Cloud SQL instance.

```bash
docker run -d --name chidock-db -p 5432:5432 \
  -e POSTGRES_PASSWORD=dev postgis/postgis:16-3.4
```

- Schema changes are numbered SQL migration files in the backend folder of the monorepo; the same files run locally and, as the admin user, against Cloud SQL.
- Local connections use a password; production uses IAM auth. The backend reads its connection settings from environment variables, so the code is the same in both.
- To get real data, run the refresh job locally once against the live Divvy feed; the first run fills `snapshots` and writes the full `history` baseline.

## Open questions

- [ ] History retention: kept permanently for now. Check its size after the first week with `SELECT pg_size_pretty(pg_total_relation_size('history'));` and decide whether old rows move to Cloud Storage.
- [ ] Migration tooling: plain SQL files with a small runner, or a library such as node-pg-migrate?
- [ ] PostgreSQL major version for the Cloud SQL instance (the local Docker tag must match).
- [ ] Recently-reported cutoff used in the read queries (`$4`).
- [ ] Should `history` also log `name` or `location` changes when a station is renamed or moved?
- [ ] Is point-in-time recovery worth its extra log storage, or are daily backups enough?
