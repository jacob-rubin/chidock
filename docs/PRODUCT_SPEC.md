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

1. **Search.** The user opens the app to a map centered on their location, with a search bar and saved places pinned below it. They type a destination or tap a saved one.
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
- Station snapshot more than 10 minutes old (refresh job failing): show a "data may be outdated" banner.

## Features

| Feature | What it does | Notes |
| --- | --- | --- |
| Station selection | Nearest pickup with at least N bikes; nearest dropoff with at least N open docks | N defaults to 2, adjustable in settings, and counts all bikes (classic and e-bike). "Nearest" means straight-line distance. Skip stations reported as not renting or not returning, or whose last report is more than 60 minutes old. |
| Walk + bike route map | Three-leg route drawn on the map with per-leg distance and time | The backend calls the Apple Maps Server API for walking and cycling directions. The map itself is native Apple Maps. |
| Trip mode | One screen that follows the user through walk, ride, and walk, advancing automatically at each station | Live location on the full route, with the current leg's steps listed below. A leg completes within about 30 m of its station; if the user is in Apple Maps or the Divvy app, it advances when they return. Each leg's Navigate button opens Apple Maps in walking or cycling mode (cycling by URL needs iOS 18.4+; older versions need a small native module using MKMapItem launch options). No in-app voice guidance or rerouting in v1. |
| Ride time estimate | Total trip time and ride-leg time | Ride leg comes from Apple Maps' cycling duration. |
| Cost estimate | Estimated ride cost by rider type (member, single ride, day pass) and bike type (classic, e-bike) | User sets their rider type once. Prices come from Divvy's GBFS system\_pricing\_plans feed if Divvy publishes it, otherwise from a backend config with a "prices as of" date. Shown as approximate. |
| Saved commutes | Named trips (e.g. "Home to Work") with fixed origin and destination | Stored on device. One tap re-runs the lookup with live data. Pickup is always chosen near the saved origin, even if the user opens it from somewhere else. |

## Data and architecture

The app talks only to a small backend that wraps the Divvy feed and Apple Maps. It runs as a Cloud Run service on Google Cloud. A separate Cloud Run job, run by Cloud Scheduler, refreshes station data into Cloud SQL for PostgreSQL.

&#91;embedded content: architecture · app, API service, refresh job, external services\]

The backend keeps the client thin: one call returns a full trip, and maps API keys never ship in the app.

**Stack**

- **App:** React Native, iOS first. Maps render with native Apple Maps through react-native-maps.
- **Backend:** one Cloud Run service on Google Cloud. Station data comes from a separate Cloud Run job that Cloud Scheduler runs every minute.
- **Storage:** Cloud SQL for PostgreSQL with PostGIS holds the latest row for every station and an append-only history of count and flag changes. No user data is stored server-side; saved commutes stay on the phone.
- **Maps:** Apple Maps Server API for search, autocomplete, geocoding, and walking and cycling directions, called only from the backend. The API service signs Apple Maps access tokens with a private Maps key kept in Secret Manager and caches each token until it expires.
- **Security:** Firebase App Check (App Attest on iOS) protects every request. Separate IAM database users let the API read current stations and only the refresh job write station data. Simulator and development builds use App Check's debug provider.
- **Region:** `us-central1` (Iowa) for Cloud Run, Cloud SQL, and Cloud Scheduler, the closest Google Cloud region to Chicago.
- **Monitoring:** Cloud Monitoring alerts when the refresh job fails several runs in a row or stops writing fresh snapshots.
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

- **Station refresh:** a separate Cloud Run job fetches `station_information` and `station_status`, merges them by station ID, and stamps one fetch time. In one transaction it appends history only for new stations or changed counts and flags, then upserts every current station. If Divvy fails, nothing is written. The task timeout is under 60 seconds with at most one retry, and an older overlapping run cannot overwrite a newer fetch.
- **Station reads:** station endpoints use read-only SQL transactions over the newest fetch. PostGIS filters and orders nearest stations, and `/stations/{id}` uses a primary-key lookup. Each request reads a few rows, and Divvy is never called on the request path.

**Identity and storage**

- No accounts and no server-side user data. Saved commutes and settings stay on the phone.
- Cloud SQL stores only station data: the current station set, and a permanent history of new stations and of changes to bike counts, dock counts, and renting flags. A station that leaves the feed and later returns with the same counts and flags does not add a history row. History does not record name, location, or report-time changes.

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

v1 ships the API service and refresh job with the core lookup, route map, trip mode, and saved commutes; cost estimates and alerts follow in v1.1.

**v1 (MVP)**

- API service (`/trip`, `/places/search`, and `/stations` endpoints) and the station refresh job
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
- CTA + Divvy combined trips
- In-app turn-by-turn navigation with voice guidance and rerouting
- Live Activity on the lock screen and Dynamic Island during trip mode

**Open questions**

- [ ] Should threshold N differ for pickup and dropoff?
- [ ] Is ChiDock available on the App Store and Google Play, and clear in a USPTO trademark search?
- [ ] Do Apple's terms allow showing Apple Maps Server API results in the Android app later, or will Android need its own provider?
