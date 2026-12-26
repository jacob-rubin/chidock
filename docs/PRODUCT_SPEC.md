# ChiDock — Product Spec

Sep 27, 2026 · @Jacob

## Overview

The app answers one question for a Chicago commuter: where do I grab a Divvy bike near me, and where can I dock it near my destination? The user types a destination; the app returns a pickup station with bikes, a dropoff station with open docks, and the full walk + ride + walk route.

**Target users:** everyday Chicago commuters who ride Divvy on a regular route and occasionally somewhere new.

**Platform:** iOS first, built in React Native so Android can follow later.

**Name:** ChiDock — "Find bikes and open docks across Chicago." App Store subtitle (30-character limit): "Bikes & open docks in Chicago." Backups: ChiStation, ChiPedal, ChiSpot.

**Goals**

- Get from "where am I going" to a usable pickup and dropoff pair in under 10 seconds.
- Avoid sending someone to an empty station or a full dock.
- Make repeat commutes one tap.

**Non-goals (v1)**

- Unlocking, reserving, or paying for bikes (handled by the Divvy/Lyft app).
- Multimodal trips with CTA.
- User accounts.
- Android (React Native keeps it open for later).

## Core user flow

The main flow is four screens: search, results, route, trip mode.

1. **Search.** The user opens the app to a map centered on their location, with a search bar and saved commutes pinned below it. They type a destination, tap a recent one in search, or tap a saved commute. Search, Plan a ride and Add commute show the last five destinations picked in any of them, and filter them as the user types. Results and recent places are listed under a map that shows each one as a pin with the same number. Sliding a recent place deletes it. Starting points and saved commutes don't add to the list.
2. **Results.** The app picks two stations:
   - **Pickup:** the nearest station to the user with at least the minimum bike count (default 2).
   - **Dropoff:** the nearest station to the destination with at least the minimum open docks (default 2).
   - Each card shows station name, walking distance, live bike/dock counts, and when the data was last updated.
3. **Route.** A map shows three legs: walk to pickup, ride to dropoff, walk to destination, with total trip time. A "Start trip" button enters trip mode.
4. **Trip mode.** One screen follows the user through all three legs: the full route on the map with their live location, the current leg highlighted, and that leg's steps below. It advances to the next leg when they reach the pickup or dropoff station. Each leg has a "Navigate" button that opens Apple Maps for that leg, and at the pickup an "Unlock in Divvy" button opens the Divvy/Lyft app. A "Save this trip" option stores it as a commute.

**Edge cases**

- No station meets the threshold within a 5-minute walk (about 400 m): show the best available station with a low-availability warning.
- Pickup and dropoff resolve to the same station: suggest walking instead.
- Location permission denied: ask the user for a starting address.
- Backend unreachable: show an error state with a retry button. v1 has no offline fallback.
- Destination outside the Divvy service area (no station within about 1.5 km of it): say so instead of routing to a distant station.
- Station snapshot more than 10 minutes old (refresh service failing): show a "data may be outdated" banner.

## Features

| Feature | What it does | Notes |
| --- | --- | --- |
| Station selection | Nearest pickup with at least N bikes; nearest dropoff with at least N open docks | N defaults to 2, adjustable in settings, and counts all bikes (classic and e-bike). "Nearest" means straight-line distance. Skip stations reported as not renting or not returning, or whose last report is more than 60 minutes old. |
| Walk + bike route map | Three-leg route drawn on the map with per-leg distance and time | The backend calls the Apple Maps Server API for walking and cycling directions. The map itself is native Apple Maps. |
| Trip mode | One screen that follows the user through walk, ride, and walk, advancing automatically at each station | Live location on the full route, with the current leg's steps listed below. A leg completes within about 30 m of its station; if the user is in Apple Maps or the Divvy app, it advances when they return. Each leg's Navigate button opens Apple Maps in walking or cycling mode. No in-app voice guidance or rerouting in v1. |
| Ride time estimate | Total trip time and ride-leg time | Ride leg comes from Apple Maps' cycling duration. |
| Cost estimate | Estimated ride cost by rider type (member, single ride, day pass) and bike type (classic, e-bike) | User sets their rider type once. Prices come from Divvy's GBFS system\_pricing\_plans feed if Divvy publishes it, otherwise from a backend config with a "prices as of" date. Shown as approximate. |
| Saved commutes | Named trips (e.g. "Home to Work") with fixed origin and destination | Stored on device as Apple Place IDs, coordinates when the start was the rider's own location, or the words the rider typed when Apple gives an address no Place ID. A typed address is saved only if searching those words finds the same place again. Otherwise ChiDock asks for the full address. One tap looks the places up again and re-runs the trip with live data. If Apple no longer finds a place, the rider saves the commute again. Settings shows only the commute's name. Pickup is always chosen near the saved origin, even if the user opens it from somewhere else. |

## Data and architecture

The app talks only to a small backend that wraps the Divvy feed and Apple Maps. It runs as a Cloud Run service on Google Cloud. A separate internal-only Cloud Run service, called by Cloud Scheduler every minute, refreshes station data into Cloud SQL (PostgreSQL) and records station changes in BigQuery.

*Diagram: The app talks only to its backend, which wraps Divvy and Apple Maps (architecture · app, API service, refresh service, external services)*

The backend keeps the client thin: one call returns a full trip, and maps API keys never ship in the app.

**Stack**

- **App:** React Native, iOS first. Maps render with native Apple Maps through react-native-maps.
- **Backend:** the API, a public Cloud Run service on Google Cloud. Station data comes from a separate Cloud Run internal-only service that Cloud Scheduler calls every minute. In dev, Cloud Scheduler calls it every five minutes instead, and the stale-data alert waits 15 minutes.
- **Storage:** Cloud SQL for PostgreSQL, with the PostGIS extension, holds one table, snapshots, with one row per station holding its latest state. Station history goes to BigQuery: a table that gets a row only when a station's counts or flags change, kept permanently for now. The smallest shared-core instance (db-f1-micro, about $8 a month plus a 10 GB disk) is enough for v1; Cloud SQL has no free tier. Local development runs the postgis/postgis Docker image so queries match production. No user data is stored server-side; saved commutes and recent places stay on the phone.
- **Maps:** Apple Maps Server API for search, autocomplete, geocoding, and walking and cycling directions, called only from the backend. The API service signs Apple Maps access tokens with a private Maps key kept in Secret Manager and caches each token until it expires.
- **Security:** Firebase App Check (App Attest on iOS) on the existing Google Cloud project. The API service verifies the App Check token on every request. It connects to Cloud SQL as a database user with SELECT only; only the refresh service's user can write. Both use Cloud Run's built-in Cloud SQL connection with IAM database authentication, so no database passwords are stored. The refresh service accepts only internal traffic and requires IAM auth, so only Cloud Scheduler's service account can call it, with an OIDC token. The refresh service's own account, `chidock-refresh`, is the only one that can write to the BigQuery history dataset. Simulator and development builds use App Check's debug provider, since App Attest only works on real devices.
- **Region:** `us-central1` (Iowa) for Cloud Run, Cloud SQL, Cloud Scheduler, and the BigQuery history dataset, the closest Google Cloud region to Chicago.
- **Monitoring:** Cloud Monitoring alerts when the refresh service returns errors several minutes in a row or when the newest `fetched_at` in snapshots is more than 5 minutes old (15 minutes in dev). In production it also alerts when the API is down, returning errors or slow, when Apple Maps requests fail and when App Check rejects many requests.
- **Privacy:** the backend uses coordinates and destinations only to answer each request; they're never logged or stored.

**Backend API (v1)**

| Endpoint | Purpose | Returns |
| --- | --- | --- |
| `GET /trip?from=&to=` | Full trip lookup | Pickup and dropoff stations, three-leg route, and time estimate |
| `GET /places/search?q=&near=` | Destination search and autocomplete | Matching places with coordinates, biased to Chicago |
| `GET /stations/nearby?lat=&lng=&mode=&min=` | Station lookup without routing; `mode` is pickup or dropoff | Nearest stations meeting the threshold, with live counts |
| `GET /stations/{id}` | Re-check one station | Live bikes, docks, last-reported time |

All endpoints live under `/v1/`. Every request carries an App Check token. Every station response includes the snapshot's age, and the app shows a "data may be outdated" banner when it's more than 10 minutes old. Search results are cached, and requests are rate-limited per IP.

**Station data**

- **Station refresh:** a Cloud Run service, separate from the API service, that Cloud Scheduler calls every minute (its finest interval). It accepts only internal traffic and requires IAM auth, so only Cloud Scheduler can call it; its endpoint is designed separately. Each run fetches `station_information` and `station_status`, merges them by station ID into one compact record per station (name, coordinates, bike and e-bike counts, open docks, renting/returning flags, last reported), stamps the fetch time, and in one transaction selects the stations whose counts or flags changed since the last run and upserts every station's row in the snapshots table. After the commit, it sends those changed stations to the BigQuery history table with one streaming insert, then responds. If Divvy fails, the run fails and the previous snapshot stays in place. The change check ignores last\_reported, which ticks forward on most runs even when nothing changed; counting it would write every station every minute. Overnight, when few bikes move, a run appends only a handful of history rows. Readers never see a half-applied refresh, since the transaction commits atomically. History is outside that transaction: the BigQuery insert is tried once; if it fails, the run logs a warning and still succeeds, leaving a gap, because the next run compares against the updated snapshot and won't see that change again. Nothing deletes history rows for now; a retention rule can be added once real growth is measured. The API reads only snapshots; history is for debugging and occasional analysis. Dev and prod each have their own history dataset. The request timeout is under 60 seconds, Cloud Scheduler doesn't retry (the next minute's call is the retry), and max-instances and concurrency are both 1, so runs don't pile up; if two ever overlap, the upsert keeps whichever fetch is newer. The refresh service and the API service live in one repo and share the GBFS merge code.
- **Station reads:** Every API request that needs station data (`/trip`, `/stations/nearby`, `/stations/{id}`) queries the snapshots table with PostGIS. /trip (once near the origin, once near the destination) and /stations/nearby ask for the nearest usable stations to a point with ORDER BY location <-> point LIMIT n, served by a GiST index; /stations/{id} is a primary-key lookup. All instances serve the same snapshot, data is at most about a minute old, and Divvy is never called on the request path. Usability (renting or returning, recently reported, at least N bikes or docks) is a WHERE clause in the same query, so each request returns a few rows (about 1 KB) instead of the whole table, and no in-memory cache is needed. Straight-line distances come from ST\_Distance on the geography type, in meters. Points are built with ST\_MakePoint(lon, lat), longitude first. location is the only coordinate column; responses still give the app plain latitude and longitude, selected as ST\_Y(location::geometry) and ST\_X(location::geometry).

| Table | Primary key | Columns | Written |
| --- | --- | --- | --- |
| `snapshots` | `station_id` | name, location (PostGIS geography point, GiST-indexed), capacity (returned by the API; not tracked in history), bikes, ebikes, docks, is\_renting, is\_returning, last\_reported, fetched\_at | Upserted for every station on every run |
| `history` | None enforced; `(station_id, fetched_at)` identifies a row | bikes, ebikes, docks, is\_renting, is\_returning, name (the station's name when the row was added) | Lives in BigQuery (partitioned by month). Appended after each refresh only when a station's counts or flags change (a rename alone adds no row); never deleted for now |

To see what the backend served at a given minute, take each station's newest BigQuery history row at or before that time.

**Identity and storage**

- No accounts and no server-side user data. Saved commutes, recent places and settings stay on the phone.
- Saved commutes and recent places keep Apple Place IDs or the rider's own location or typed words. They never keep Apple's place names, addresses or coordinates, because Apple's terms allow only temporary storage of its map data. Places without a Place ID, such as many street addresses, don't appear in recent places. An unfinished trip keeps its route until it ends or expires.
- Cloud SQL stores only the latest station snapshot; BigQuery holds a permanent change history that shows what the backend served at almost any minute (a failed write can leave a gap).

## Constraints and risks

The backend keeps maps API keys off the phone, at the cost of running and paying for a server.

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| No unlock or reservation | GBFS is read-only, so a bike can be taken between lookup and arrival. | Threshold of N bikes adds buffer; handoff button opens the Divvy app. |
| Availability changes during the trip | A dock that was open at lookup may fill by arrival. | Trip mode re-checks the dropoff with `GET /stations/{id}` when the ride leg starts and whenever the user returns to the app. If it has fallen below N, it looks up a new dropoff with `/stations/nearby`. |
| Stale data | A station's report can lag or the station can go offline. | Show "updated X min ago"; skip stations that aren't renting/returning or whose last report is more than 60 minutes old. |
| Backend uptime and maps quota | Search depends on the server being up, and heavy or abusive traffic could exhaust Apple Maps' daily quota, taking search down for everyone. | Start on a free or low-cost tier; show a clear error state if it's down; require App Check, rate-limit per IP, cache geocoding results, and track Apple Maps usage against its quota. |
| Divvy feed terms | Public data use is governed by Divvy's data license. | Review the license before publishing to app stores; don't use Divvy branding without permission. |

## Scope and open questions

v1 ships the API service and refresh service with the core lookup, route map, trip mode, and saved commutes; cost estimates and alerts follow in v1.1.

**v1 (MVP)**

- API service (`/trip`, `/places/search`, and `/stations` endpoints) and the station refresh service
- Destination search and station selection with threshold N
- Walk + bike + walk route map with time estimate
- Trip mode with per-leg handoff to Apple Maps
- Saved commutes on device
- Handoff to the Divvy app
- Firebase App Check on every request

**v1.1**

- Pre-departure alerts for saved commutes. Needs its own design (device registration, a scheduler, server push, and storage) before it's built.
- Cost estimate by rider and bike type
- Backup dropoff station on the results card
- Suggest walking when it's about as fast as walk + ride + walk

**Later**

- Classic vs e-bike filter
- Separate ride-time estimates for classic bikes and e-bikes
- CTA + Divvy combined trips
- In-app turn-by-turn navigation with voice guidance and rerouting
- Live Activity on the lock screen and Dynamic Island during trip mode

**Open questions**

- [ ] Should threshold N differ for pickup and dropoff?
- [ ] How should different ride times be specified and estimated for classic bikes vs. e-bikes?
- [ ] Is ChiDock available on the App Store and Google Play, and clear in a USPTO trademark search?
- [ ] Do Apple's terms allow showing Apple Maps Server API results in the Android app later, or will Android need its own provider?
