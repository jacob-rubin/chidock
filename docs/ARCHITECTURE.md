# ChiDock — Architecture

Architecture for ChiDock v1, derived from [PRODUCT_SPEC.md](PRODUCT_SPEC.md).

ChiDock is a React Native iOS app that talks to a single small backend on Google Cloud. The backend wraps the Divvy GBFS feed and the Apple Maps Server API, so one call returns a full trip (pickup station, dropoff station, three-leg route, time estimate).

**Design principle:** the client stays thin. Maps API keys never ship in the app, and the app never calls Divvy or the Apple Maps Server API directly.

## 1. System context

```mermaid
flowchart LR
    subgraph Phone["iPhone: ChiDock app (React Native)"]
        UI["UI + react-native-maps<br/>(native Apple Maps)"]
        Local[("On-device storage<br/>saved commutes, rider type, N")]
        AC["App Check client<br/>(App Attest)"]
    end

    subgraph GCP["Google Cloud, us-central1"]
        API["Cloud Run service: API<br/>/v1/*"]
        Job["Cloud Run job: station refresh<br/>(no HTTP endpoint)"]
        Sched["Cloud Scheduler<br/>every 1 min"]
        FS[("Firestore<br/>stations/latest<br/>snapshots/* (1-day TTL)")]
        SM["Secret Manager<br/>Apple Maps private key"]
        Mon["Cloud Monitoring<br/>alerts"]
    end

    subgraph Ext["External services"]
        GBFS["Divvy GBFS<br/>station_information<br/>station_status"]
        AMS["Apple Maps Server API<br/>search, geocode, walking + cycling directions"]
        FAC["Firebase App Check"]
    end

    subgraph Handoff["Handoffs (separate apps)"]
        AM["Apple Maps app<br/>per-leg navigation"]
        Divvy["Divvy / Lyft app<br/>unlock"]
    end

    UI --> AC
    AC -- "token" --> FAC
    UI -- "HTTPS + App Check token" --> API
    UI <--> Local
    UI -. "Navigate" .-> AM
    UI -. "Unlock in Divvy" .-> Divvy

    API -- "verify token" --> FAC
    API -- "read only: get stations/latest<br/>(Divvy never called on request path)" --> FS
    API -- "read key, sign + cache token" --> SM
    API --> AMS

    Sched -- "triggers" --> Job
    Job --> GBFS
    Job -- "write only: overwrite latest,<br/>add snapshot" --> FS

    Job -. "run failures" .-> Mon
    FS -. "stations/latest age" .-> Mon
```

## 2. Component responsibilities

| Component | Does | Owns | Must not |
| --- | --- | --- | --- |
| **App** (React Native, iOS) | Search, results, route map, trip mode; attaches App Check token; hands off to Apple Maps and the Divvy app | Saved commutes, settings (rider type, N) on device; live location | Hold maps keys; call Divvy or Apple Maps Server API; send user data to be stored |
| **API service** (Cloud Run) | Verifies App Check, selects stations, fetches directions, returns results; caches search results; rate-limits per IP | Apple Maps access token cache; station selection logic | Call Divvy on the request path; write to Firestore; read snapshot history; log or store coordinates or destinations |
| **Refresh job** (Cloud Run job) | Fetches GBFS, merges by station ID, writes latest and a history copy, exits | GBFS merge code (shared with API, same repo) | Expose an HTTP endpoint; run longer than 60 s; retry more than once |
| **Firestore** | Stores the station snapshot and one day of history | `stations/latest`, `snapshots/*` | Hold any user data |
| **Secret Manager** | Holds the Apple Maps private key | Key material | Be accessed by the app or the job |
| **Cloud Scheduler** | Triggers the refresh job every minute | Schedule | — |
| **Cloud Monitoring** | Alerts on refresh failures and stale data | Alert policies | — |

Service accounts are least-privilege: the API service account can only read Firestore; only the refresh job's account can write.

## 3. Request flow: `GET /v1/trip?from=&to=`

```mermaid
sequenceDiagram
    participant App
    participant API as API service
    participant FAC as Firebase App Check
    participant FS as Firestore
    participant SM as Secret Manager
    participant AMS as Apple Maps Server API

    App->>API: GET /v1/trip (App Check token)
    API->>FAC: verify token
    FAC-->>API: valid
    API->>FS: get stations/latest
    FS-->>API: snapshot (+ fetch time)
    Note over API: Usable = renting/returning, reported within 60 min.<br/>Pickup: nearest to origin with >= N bikes.<br/>Dropoff: nearest to destination with >= N open docks.<br/>Nearest = straight-line distance.
    API->>SM: read Apple Maps key (if token expired)
    SM-->>API: private key
    Note over API: Sign Apple Maps access token, cache until expiry
    API->>AMS: walking: origin to pickup
    API->>AMS: cycling: pickup to dropoff
    API->>AMS: walking: dropoff to destination
    AMS-->>API: routes, distances, durations
    API-->>App: pickup, dropoff, 3-leg route, total time, snapshot age
```

Other v1 endpoints (all under `/v1/`, all require an App Check token, all station responses include snapshot age):

| Endpoint | Behavior |
| --- | --- |
| `GET /places/search?q=&near=` | Calls Apple Maps Server API search/autocomplete, biased to Chicago. Results cached; rate-limited per IP. |
| `GET /stations/nearby?lat=&lng=&mode=&min=` | Reads `stations/latest`, returns nearest stations meeting the threshold for `pickup` or `dropoff`. No routing. |
| `GET /stations/{id}` | Reads `stations/latest`, returns live bikes, docks, last-reported time for one station. |
| `GET /directions?from=&to=&mode=` | Calls Apple Maps Server API walking or cycling directions for one leg (trip-mode reroutes). Points at most 25 km apart; rate-limited per IP. |

## 4. Station refresh flow

```mermaid
sequenceDiagram
    participant Sched as Cloud Scheduler
    participant Job as Refresh job
    participant GBFS as Divvy GBFS
    participant FS as Firestore
    participant Mon as Cloud Monitoring

    Sched->>Job: run (every minute)
    Job->>GBFS: fetch station_information
    Job->>GBFS: fetch station_status
    alt Divvy fails
        Note over Job: Run fails, previous snapshot stays in place
        Job-->>Mon: failed run
    else Divvy ok
        Note over Job: Merge by station ID into compact records.<br/>Stamp fetch time.<br/>Check size, fail loudly if nearing 1 MiB.
        Job->>FS: overwrite stations/latest
        Job->>FS: write snapshots/{fetch time} with expireAt = +1 day
        Note over FS: TTL policy deletes expired snapshots
        Job-->>Job: exit
    end
```

- Task timeout under 60 seconds, at most one retry, so runs do not pile up. If two overlap, the later write wins.
- History is for debugging only. The API never reads it.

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

**Firestore** (station data only):

| Path | Contents |
| --- | --- |
| `stations/latest` | One compact record per station: name, coordinates, bike count, e-bike count, open docks, renting/returning flags, last reported. Plus the fetch time. |
| `snapshots/{ISO fetch time}` (e.g. `2026-10-12T08:14:00Z`) | Same shape as `stations/latest`, plus `expireAt` (+1 day) for the TTL policy. |

**On device:** saved commutes (name, fixed origin and destination), rider type, threshold N. Nothing user-related is stored server-side.

## 7. Security, privacy, and failure handling

**Security and privacy**

- Firebase App Check (App Attest on iOS) on the existing Google Cloud project. The API verifies the token on every request. Simulator and dev builds use the App Check debug provider.
- Per-IP rate limiting, cached geocoding results, and Apple Maps usage tracked against its quota.
- Least-privilege service accounts (API reads, job writes). The refresh job has no public endpoint.
- Apple Maps private key lives only in Secret Manager.
- Coordinates and destinations are used only to answer the request and are never logged or stored.

**Failure modes**

| Situation | Behavior |
| --- | --- |
| Backend unreachable | Error state with retry button; no offline fallback in v1 |
| Snapshot older than 10 minutes | "Data may be outdated" banner |
| No station meets threshold within a 5-minute walk (~400 m) | Show best available station with low-availability warning |
| Pickup and dropoff are the same station | Suggest walking instead |
| No station within ~1.5 km of destination | Say it is outside the Divvy service area; do not route |
| Location permission denied | Ask the user for a starting address |
| Divvy feed fails | Refresh run fails; previous snapshot keeps being served |

## 8. Monitoring and operations

- Cloud Monitoring alerts when the refresh job fails several runs in a row, or when `stations/latest` is more than 5 minutes old.
- Region `us-central1` for Cloud Run, Firestore, and Cloud Scheduler (closest to Chicago).
- API service and refresh job live in one repo and share the GBFS merge code.
- Each snapshot read transfers the whole snapshot (a few hundred KB); this fits the Firestore free tier at v1 traffic.

### Delivery

Delivery runs entirely in the ops project. GitHub Actions only checks pull requests. A push to `main` starts the Cloud Build trigger `chidock-main`, which builds any missing API and refresh-job images with Google Cloud Buildpacks and creates the Cloud Deploy release `chidock-<commit>`. The `chidock` pipeline deploys each release to `chidock-dev` and then, on a `vX.Y.Z` tag, to `chidock-prod`:

```mermaid
flowchart LR
    Push["push to main"] --> CB["Cloud Build: build missing images,<br/>create release"]
    CB --> Dev["chidock-dev rollout"]
    Tag["vX.Y.Z tag"] --> Promote["Cloud Build: promote if dev succeeded"]
    Dev --> Promote
    Promote --> Prod["chidock-prod rollout"]
```

Each rollout first points the refresh job at the release's refresh image (predeploy hook), then deploys the API service, then verifies: it executes the refresh job, runs the authenticated smoke checks, and in dev only runs the end-to-end suite read-only against dev Firestore. A failed dev verification blocks promotion. Terraform remains authoritative for every service setting except images and supplies them to Cloud Deploy as target parameters. Deployment identities never write Firestore and never call Divvy.

## 9. Out of scope / future

These would change the architecture and are not part of v1:

- **v1.1:** pre-departure alerts for saved commutes (needs device registration, a scheduler, server push, and storage); cost estimates (prices from GBFS `system_pricing_plans` or a backend config); backup dropoff station.
- **Possible optimization:** in-memory snapshot copy in the API if Firestore cost or latency grows.
- **Android:** may need a different maps provider depending on Apple's terms (open question in the spec).
- **Later:** CTA + Divvy trips, in-app turn-by-turn navigation, Live Activity.
