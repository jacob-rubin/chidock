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

The app talks only to a small backend that wraps the Divvy feed and Apple Maps. It runs as a Cloud Run service on Google Cloud. A separate Cloud Run job, run by Cloud Scheduler every minute, refreshes station data into Firestore.

&#91;embedded content: architecture · app, API service, refresh job, external services\]

The backend keeps the client thin: one call returns a full trip, and maps API keys never ship in the app.

**Stack**

- **App:** React Native, iOS first. Maps render with native Apple Maps through react-native-maps.
- **Backend:** one Cloud Run service on Google Cloud. Station data comes from a separate Cloud Run job that Cloud Scheduler runs every minute.
- **Storage:** Firestore holds the latest station snapshot (stations/latest) and a one-day history of snapshots for debugging. No user data is stored server-side; saved commutes stay on the phone.
- **Maps:** Apple Maps Server API for search, autocomplete, geocoding, and walking and cycling directions, called only from the backend. The API service signs Apple Maps access tokens with a private Maps key kept in Secret Manager and caches each token until it expires.
- **Security:** Firebase App Check (App Attest on iOS) on the existing Google Cloud project. The API service verifies the App Check token on every request. Its service account can only read Firestore; only the refresh job's account can write. Simulator and development builds use App Check's debug provider, since App Attest only works on real devices.
- **Region:** `us-central1` (Iowa) for Cloud Run, Firestore, and Cloud Scheduler, the closest Google Cloud region to Chicago.
- **Monitoring:** Cloud Monitoring alerts when the refresh job fails several runs in a row or `stations/latest` is more than 5 minutes old.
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

- **Station refresh:** a Cloud Run job, separate from the API service, that Cloud Scheduler runs every minute (its finest interval). It has no HTTP endpoint, so there's nothing public to protect. Each run fetches `station_information` and `station_status`, merges them by station ID into one compact record per station (name, coordinates, bike and e-bike counts, open docks, renting/returning flags, last reported), stamps the fetch time, overwrites the stations/latest document with it, writes a timestamped copy to the snapshots collection, and exits. If Divvy fails, the run fails and the previous snapshot stays in place. Each history document's ID is its fetch time (e.g. 2026-10-12T08:14:00Z) and it carries an expireAt one day ahead; a Firestore TTL policy deletes it, keeping history around 400–800 MB, within the free tier. History is for debugging only; the API never reads it. Before writing, the job checks the snapshot's size and fails loudly if it nears Firestore's 1 MiB document limit. The task timeout is under 60 seconds with at most one retry, so runs don't pile up; if two ever overlap, the later write wins. The job and the API service live in one repo and share the GBFS merge code.
- **Station reads:** Every API request that needs station data (`/trip`, `/stations/nearby`, `/stations/{id}`) reads stations/latest from Firestore with a direct get. All instances serve the same snapshot, data is at most about a minute old, and Divvy is never called on the request path. Usability (renting, recently reported, at least N bikes) is decided per request. Each read transfers the whole snapshot (a few hundred KB); at v1 traffic that fits Firestore's free tier, and an in-memory copy can be added later if cost or latency grows.

**Identity and storage**

- No accounts and no server-side user data. Saved commutes and settings stay on the phone.
- Firestore stores only station data: the latest snapshot and a one-day history that shows exactly what the backend served at any minute.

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
