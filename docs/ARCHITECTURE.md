# ChiDock — Architecture

Architecture for ChiDock v1, derived from [PRODUCT_SPEC.md](PRODUCT_SPEC.md).

ChiDock is a React Native iOS app that talks to a small backend on Google Cloud. The backend wraps the Divvy GBFS feed and Apple Maps Server API, so one call returns a full trip. The client stays thin. Maps API keys never ship in the app, and the app never calls Divvy or the Apple Maps Server API directly.

## 1. System context

```mermaid
flowchart LR
    subgraph Phone["iPhone: ChiDock app"]
        UI["UI + react-native-maps"]
        Local[("On-device storage<br/>saved commutes, recent places, settings")]
        AC["App Check client"]
    end
    subgraph GCP["Google Cloud, us-central1"]
        API["Cloud Run service: API"]
        Svc["Cloud Run service: refresh"]
        Sched["Cloud Scheduler"]
        DB[("Cloud SQL for PostgreSQL<br/>PostGIS: snapshots")]
        BQ[("BigQuery<br/>chidock.history")]
        SM["Secret Manager<br/>Apple Maps private key"]
        Mon["Cloud Monitoring"]
    end
    GBFS["Divvy GBFS"]
    AMS["Apple Maps Server API"]
    FAC["Firebase App Check"]
    AM["Apple Maps app"]
    Divvy["Divvy / Lyft app"]

    UI --> AC
    AC -- "token" --> FAC
    UI -- "HTTPS + App Check token" --> API
    UI <--> Local
    UI -. "Navigate" .-> AM
    UI -. "Unlock in Divvy" .-> Divvy
    API -- "verify token" --> FAC
    API -- "read-only SQL" --> DB
    API -- "read key, sign + cache token" --> SM
    API --> AMS
    Sched -- "POST / (OIDC)" --> Svc
    Svc --> GBFS
    Svc -- "one write transaction" --> DB
    Svc -- "insert changed stations" --> BQ
    Svc -. "refresh failures and snapshot_written" .-> Mon
```

## 2. Component responsibilities

| Component | Does | Owns | Must not |
| --- | --- | --- | --- |
| **App** | Search, results, route map, trip mode; attaches App Check tokens | Saved commutes, recent places and settings on device | Hold maps keys; call Divvy or Apple Maps directly |
| **API service** | Verifies App Check, selects stations through SQL, fetches directions, caches search results | Apple Maps token cache | Call Divvy; write station data; read or write BigQuery history; log coordinates or destinations |
| **Refresh service** | Runs one refresh per scheduled request | Feed fetching and transactional writes | Accept requests from outside the project or from any identity but the scheduler; run longer than 50 seconds; retry within a run |
| **Cloud SQL** | Stores current station rows | `snapshots`, PostGIS GiST index | Hold user data |
| **BigQuery** | Stores the station change history for debugging and analysis | `chidock.history` | Be written by any account but `chidock-refresh`; be read by the API |
| **Secret Manager** | Holds the Apple Maps private key | Key material | Be accessed by the app or the refresh service |
| **Cloud Scheduler** | Calls `POST /` with the scheduler's OIDC token | Schedule | Call the refresh service as any other identity |
| **Cloud Monitoring** | Alerts on refresh failures and stale data in both environments, and on API problems in prod | Alert policies | Read coordinates, searches, destinations or full request URLs |

Each workload signs in as its own IAM database user through Google's Node.js Cloud SQL connector. The API user has `SELECT` on `snapshots`; the refresh user has `SELECT, INSERT, UPDATE` on `snapshots`. Neither can delete rows. Deployment identities have no database access. The developer, `jacob.rubin18@gmail.com`, is the only human IAM superuser and signs in through the Cloud SQL Auth Proxy (see [terraform/README.md](../terraform/README.md#signing-in-to-cloud-sql-as-yourself)).

## 3. Request flow: `GET /v1/trip?from=&to=`

```mermaid
sequenceDiagram
    participant App
    participant API as API service
    participant FAC as Firebase App Check
    participant DB as Cloud SQL
    participant BQ as BigQuery
    participant AMS as Apple Maps Server API

    App->>API: GET /v1/trip (App Check token)
    API->>FAC: verify token
    FAC-->>API: valid
    API->>DB: BEGIN READ ONLY, REPEATABLE READ
    API->>DB: newest fetched_at, service-area and nearest-station queries
    DB-->>API: small candidate sets from one refresh
    API->>DB: COMMIT
    Note over API: chooseSelection applies near, low-availability, and far warnings
    API->>AMS: walking, cycling, walking directions
    AMS-->>API: routes, distances, durations
    API-->>App: pickup, dropoff, route, snapshot age
```

Every station request uses one read-only repeatable-read transaction. SQL considers only rows from the newest `fetched_at`, filters usability and thresholds, and uses `ST_Distance` and `ST_DWithin` on WGS 84 geography. The GiST index finds candidates by spherical distance. A bounded radius query ranks the final candidates by the exact distance returned to the client. `/stations/{id}` is a primary-key lookup; `/stations/nearby` returns at most the requested limit; trip selection reads small candidate sets rather than the whole table.

Other endpoints also require App Check. Station responses include snapshot age.

| Endpoint | Behavior |
| --- | --- |
| `GET /v1/places/search?q=&near=` | Calls Apple Maps search and autocomplete, biased to Chicago. Each place carries its Apple Place ID, or null when Apple gives none. Results are cached. |
| `GET /v1/places?ids=` | Looks up to 5 saved Place IDs again in one Apple Maps call. IDs that no longer have a place are left out. Never cached. |
| `GET /v1/stations/nearby?lat=&lng=&mode=&min=` | Returns the nearest stations meeting the threshold for pickup or dropoff. |
| `GET /v1/stations/{id}` | Returns current counts and last-reported time for one station. |
| `GET /v1/directions?from=&to=&mode=` | Gets walking or cycling directions for one leg. Points must be at most 25 km apart. |

## 4. Station refresh flow

```mermaid
sequenceDiagram
    participant Sched as Cloud Scheduler
    participant Svc as Refresh service
    participant GBFS as Divvy GBFS
    participant DB as Cloud SQL

    Sched->>Svc: POST / (OIDC)
    Svc->>GBFS: fetch station_information and station_status
    alt Divvy fails
        Note over Svc: Request fails; previous committed rows stay available
    else Divvy ok
        Note over Svc: Merge by station ID and stamp one fetched_at
        Svc->>DB: one statement: guarded upsert into snapshots, returning changed stations
        Svc->>BQ: insert changed stations (one attempt)
    end
```

The service runs on Google's Functions Framework and answers only `POST /`: `204` after a refresh succeeds and `500` after it fails. Each request runs one refresh and writes `snapshots` in a single SQL statement, so readers never see a half-applied refresh. The statement returns the stations whose counts or flags changed, and the service then sends them to BigQuery with one streaming insert. If that insert fails, the service logs a `history_write_failed` warning and the refresh still succeeds. The upsert guard keeps the newer fetch when two requests overlap. Each run logs one summary line: `snapshot_written` with `stationCount`, `changedCount`, and `durationMs`, or `refresh_failed` with the error message. The request timeout is 50 seconds. A failed refresh is not retried within the run; the next scheduled call tries again.

## 5. Trip mode and availability re-check

```mermaid
stateDiagram-v2
    [*] --> WalkToPickup: Start trip
    WalkToPickup --> Ride: within 30 m of pickup, or user returns from Apple Maps or Divvy app
    Ride --> WalkToDestination: within 30 m of dropoff, or user returns from Apple Maps
    WalkToDestination --> [*]: arrived

    state Ride {
        [*] --> RecheckDropoff: ride leg starts
        RecheckDropoff --> Ok: docks at least N
        RecheckDropoff --> NewDropoff: docks below N, call stations nearby
        Ok --> [*]
        NewDropoff --> [*]
    }
```

- The dropoff re-check (`GET /stations/{id}`) also runs whenever the user returns to the app.
- Each leg has a **Navigate** button (Apple Maps, walking or cycling). The pickup has an **Unlock in Divvy** button. **Save this trip** stores the commute on the device.
- No in-app voice guidance or rerouting in v1.

## 6. Data model

`snapshots` has one row per station: ID, name, PostGIS `geography(Point, 4326)`, capacity, bikes, e-bikes, docks, renting and returning flags, last-reported time, and fetch time. `snapshots_location_idx` is a GiST index on location.

History lives in the BigQuery table `chidock.history`, partitioned by month on `fetched_at`. Each row holds a station ID, the station's name at that moment, the fetch time, bikes, e-bikes, docks, renting, and returning. A row is added when a station is new or one of those tracked values changes. Name, location, capacity, last-reported, and fetch-time changes update `snapshots` without adding history; a renamed station's next row carries the new name. History is kept permanently for now. It is for debugging and occasional analysis, so a failed insert leaves a gap, and two overlapping refreshes can rarely add the same change twice with identical values.

| Column group | Adds history | Reason |
| --- | --- | --- |
| Bikes, e-bikes, docks, renting, returning | Yes | Changes what riders can do |
| Last reported, fetched at | No | Would add rows every run |
| Name | No; each row records the current name | Lets analysis read station names without joining `snapshots` |
| Location, capacity | No | Latest value belongs in `snapshots` |

To recover the last recorded counts and flags at a point in time:

```sql
SELECT * EXCEPT (rn)
FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY fetched_at DESC) AS rn
  FROM chidock.history
  WHERE fetched_at <= @at
)
WHERE rn = 1;
```

On-device storage contains saved commutes, recent places and settings. Places are stored as Apple Place IDs, the rider's own location or the address they typed, and looked up again when the rider opens them (TD-38). Nothing user-related is stored server-side.

## 7. Security, privacy, and failure handling

- Firebase App Check protects every `/v1/*` route; the API also enforces per-IP rate limits.
- IAM database authentication uses short-lived Google tokens. Connections are encrypted; the instance has a public IP with no authorized networks.
- Only the built-in `postgres` user owns the tables. Its password is set interactively and never enters Terraform or the repository.
- Apple Maps key material lives only in Secret Manager.
- Coordinates, destinations, full URLs, SQL text, and SQL parameters are never logged.
- If Divvy fails, the previous committed snapshot remains available. An empty table or database read failure returns `SNAPSHOT_UNAVAILABLE`.

**Failure modes**

| Situation | Behavior |
| --- | --- |
| Backend unreachable | Error state with retry button; no offline fallback in v1 |
| Snapshot older than 10 minutes | "Data may be outdated" banner |
| No station meets threshold within a 5-minute walk (~400 m) | Show best available station with low-availability warning |
| Pickup and dropoff are the same station | Suggest walking instead |
| No station within ~1.5 km of destination | Say it is outside the Divvy service area; do not route |
| Location permission denied | Ask the user for a starting address |

## 8. Monitoring, cost, and operations

Cloud Monitoring alerts when `chidock-refresh` returns more than two 5xx responses in the failure window, and when a recent `snapshot_written` event is absent. Dev refreshes every five minutes with a fifteen-minute stale threshold; prod refreshes every minute with a five-minute threshold. All runtime resources use `us-central1`. Request-based billing charges CPU only while a refresh request is running. At about three seconds a call, both environments stay inside Cloud Run's free tier, about $0–3 a month, compared with the job's one-minute minimum of about $44 a month in prod and $10 in dev.

In prod only, Cloud Monitoring also alerts when the API is unreachable, returns errors, responds slowly, gets Apple Maps failures or rejects many App Check tokens. These alerts read Cloud Run's request counts, an uptime check on `/health` and two counts of API log events. See [production API alerts](../terraform/README.md#production-api-alerts) for limits and gaps.

Each environment has one Enterprise-edition PostgreSQL 18 `db-f1-micro` instance, 10 GB SSD with automatic increase, daily backups at 08:00 UTC, and no point-in-time recovery. Dev disables deletion protection; prod enables it. The estimated monthly cost is about $7.67 for the instance, $1.70 for storage, under $0.50 for backups. BigQuery history costs a few dollars a year: streaming inserts bill each row as at least 1 KB at $0.05 per GB, and the monthly free tier covers 10 GiB of storage and 1 TiB of queries. The shared-core tier has no SLA; `db-g1-small` would cost about $26 monthly. The existing $25 budget remains.

### Local development

Start Docker Desktop, then run `pnpm db:up`. This starts `postgis/postgis:18-3.6`, creates `chidock`, local API and refresh roles, and applies `db/schema.sql`. `pnpm job:run` runs one refresh against the local database. `pnpm --filter @chidock/refresh-job serve:local` serves `POST /` on port 8080. `pnpm dev:api` starts the API. Use `pnpm db:psql` for a shell and `pnpm db:down` to delete the throwaway container. Integration tests create isolated databases and require the same Docker service.

### Delivery

A push to main builds and deploys dev, then runs smoke and the dev-only e2e suite. If they pass, the same workflow run deploys those images to production without rebuilding. Production smoke-tests the new API before it gets traffic, switches the refresh service, and waits for station data fetched by the new version before moving API traffic. If a step fails, it puts the old refresh service back; the API has not changed yet. Cloud Scheduler calls `POST /` on its normal cadence; deployments never call it. Terraform remains authoritative for infrastructure and Cloud Run configuration. Deployers have no database grants.

### Open questions

- Decide a BigQuery history retention rule after measuring growth.
- Decide whether rename or move events need their own audit stream.

## 9. Out of scope / future

- **v1.1:** pre-departure alerts, cost estimates, backup dropoff station.
- **Android:** may need a different maps provider.
- **Later:** CTA + Divvy trips, in-app turn-by-turn navigation, Live Activity.
