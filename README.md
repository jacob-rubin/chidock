<div align="center">

<img src="mobile/assets/icon.png" alt="ChiDock app icon" width="88" />

# ChiDock

**A Divvy companion app for navigating from place to place across Chicago.**

[![CI](https://github.com/jacob-rubin/chidock/actions/workflows/ci.yml/badge.svg)](https://github.com/jacob-rubin/chidock/actions/workflows/ci.yml)
[![Codemagic build status](https://api.codemagic.io/apps/6b234c618d16f12771e1ca5c/ios-testflight/status_badge.svg)](https://codemagic.io/app/6b234c618d16f12771e1ca5c/ios-testflight/latest_build)
![iOS 26+](https://img.shields.io/badge/iOS-26%2B-1A73E8)
![Expo + Fastify](https://img.shields.io/badge/stack-Expo%20%2B%20Fastify-1C1F25)
![Google Cloud](https://img.shields.io/badge/cloud-Google%20Cloud-4285F4)
![Divvy GBFS 2.3](https://img.shields.io/badge/data-Divvy%20GBFS%202.3-C2410C)

<p>
  <a href="#what-is-chidock">Overview</a> ·
  <a href="#app-preview">App Preview</a> ·
  <a href="#how-it-works">Architecture</a> ·
  <a href="#tech-stack">Tech Stack</a> ·
  <a href="#api-overview">API</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#documentation">Docs</a>
</p>

</div>

---

## What is ChiDock?

**ChiDock** is a Divvy companion app for navigating from place to place across Chicago by Divvy bike. Enter where you want to go—or tap a saved commute—and ChiDock plans the whole **walk → bike → walk** trip: pairing a nearby pickup station with available bikes, a dropoff station with open docks near your destination, and step-by-step guidance from door to door.

While you ride, ChiDock keeps watching your destination station and automatically reroutes you to a nearby open dock if it fills up.

### Key features

- **Smart station pairing** — Selects the nearest usable pickup station with at least *N* bikes (default `2`, configurable) and nearest dropoff station with at least *N* open docks. Offline or stale stations (>60 min) are skipped, and edge cases surface clear low-availability, out-of-area, or walk-instead guidance.
- **Full walk · ride · walk routing** — Plans all three legs with per-leg walking and cycling times, distances, and step-by-step maneuvers through the Apple Maps Server API.
- **Live trip mode & automatic dock rerouting** — Follows your progress across all three legs on native Apple Maps, hands off navigation to Apple Maps or bike unlock to the Divvy app, and re-checks your dropoff station while you ride—automatically rerouting you to a nearby open dock if your target fills up.
- **One-tap saved commutes** — Store regular trips like *Home → Work* on-device and re-run them against live bike and dock counts with a single tap.
- **Private by design** — No user accounts and no server-side user data. Saved commutes, recent places and preferences stay on your iPhone, and the backend never logs coordinates, search queries, destinations, or full request URLs.

## App preview

ChiDock is a dark-mode iOS app built with SwiftUI controls, iOS 26 Liquid Glass floating surfaces, and native Apple Maps. *(Design screens shown below; browse all 20 screens in [`docs/design/`](docs/design/README.md).)*

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/design/screens/01-search.png" alt="ChiDock home map showing nearby Divvy bikes and saved commutes" width="195" />
      <br />
      <sub><b>1. Search &amp; live map</b><br />Nearby bike counts and one-tap saved commutes</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/design/screens/02-results.png" alt="ChiDock station pairing screen with pickup bikes and dropoff open docks" width="195" />
      <br />
      <sub><b>2. Station pairing</b><br />Live classic/e-bike pickup and open-dock dropoff</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/design/screens/03-route.png" alt="ChiDock three-leg walk, ride, and walk route overview" width="195" />
      <br />
      <sub><b>3. Three-leg route</b><br />Walk, bike, and final walk with total arrival time</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/design/screens/04c-riding.png" alt="ChiDock live trip mode while riding to the dropoff station" width="195" />
      <br />
      <sub><b>4. Live trip mode</b><br />Turn-by-turn steps with Apple Maps handoff</sub>
    </td>
  </tr>
</table>

<details>
<summary>More screens: Divvy app handoff &amp; automatic mid-ride dropoff rerouting</summary>

<br />

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/design/screens/04-trip-walk-to-pickup.png" alt="ChiDock walk-to-pickup leg with Unlock in Divvy and Navigate buttons" width="210" />
      <br />
      <sub><b>Walk to pickup</b><br />Jump straight into the Divvy app to unlock or Apple Maps to navigate</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/design/screens/05-dropoff-rerouted.png" alt="ChiDock automatic mid-ride dropoff reroute banner when a station fills up" width="210" />
      <br />
      <sub><b>Automatic dropoff reroute</b><br />If your destination dock fills up mid-ride, ChiDock switches to the next open station</sub>
    </td>
  </tr>
</table>

</details>

## How it works

The iOS client stays thin and ships with **zero map API keys**. Every request goes through ChiDock's backend on Google Cloud, while a separate internal refresh service keeps station counts up to date in PostGIS.

![ChiDock system architecture](docs/architecture.svg)

- **Strict service boundary** — Only the internal refresh service calls Divvy's [GBFS 2.3](https://gbfs.lyft.com/gbfs/2.3/chi/gbfs.json) feeds and writes to Postgres. The public API connects with a `SELECT`-only IAM database role and never calls Divvy on the request path.
- **Fast, consistent spatial lookups** — Station rows are upserted atomically in a single statement, and API reads run in a repeatable-read transaction backed by a PostGIS GiST index so all instances serve the same snapshot in milliseconds.
- **Change-only history** — After each refresh, stations whose bike/dock counts or renting/returning flags changed are streamed to BigQuery for debugging and analysis.
- **Automated delivery** — Infrastructure lives in Terraform (`terraform/`). Merges to `main` build Cloud Buildpacks images, deploy and run E2E checks in dev, and automatically promote verified images to prod with rollback protection. Codemagic sends iOS builds to internal TestFlight testers. [App Store releases](docs/runbooks/ios-release.md#restore-app-store-releases) are paused.

## Tech stack

| Layer | Technologies |
| --- | --- |
| **iOS App** (`mobile/`) | React Native, Expo 58, Expo Router, TypeScript, NativeWind, SwiftUI (`@expo/ui`), Liquid Glass (`expo-glass-effect`), `react-native-maps`, TanStack Query, Zustand, Firebase App Check (App Attest) |
| **Backend API** (`services/api/`) | Node.js 24+, TypeScript, Fastify 5, Zod, OpenAPI (`@fastify/swagger`), Apple Maps Server API, Firebase Admin |
| **Refresh Service** (`services/refresh-job/`) | Node.js 24+, TypeScript, Google Functions Framework, Divvy GBFS 2.3 |
| **Shared Domain** (`packages/shared/`) | TypeScript, Zod GBFS schemas, feed merge, station selection, geospatial & Postgres helpers |
| **Data & Cloud** | Google Cloud Run, Cloud SQL (PostgreSQL 18 + PostGIS), BigQuery, Cloud Scheduler, Secret Manager, Cloud Monitoring |
| **Infra, CI & Testing** | Terraform, GitHub Actions, Cloud Buildpacks (`pack`), Codemagic, Vitest, Jest + React Native Testing Library |

## API overview

All `/v1/*` routes require a Firebase App Check token (can be disabled locally via `APP_CHECK_ENFORCED=false`) and enforce per-IP rate limits. See [`docs/api/openapi.json`](docs/api/openapi.json) for the full OpenAPI schema and [`services/api/postman/README.md`](services/api/postman/README.md) for the Postman collection.

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Unauthenticated liveness check |
| `GET /v1/trip` | Plan a full trip: pickup station, dropoff station, 3-leg walk/ride/walk route, and time estimates |
| `GET /v1/places/search` | Chicago-biased destination search and autocomplete (up to 5 results) |
| `GET /v1/stations/nearby` | Nearest usable pickup or dropoff stations meeting a bike or open-dock threshold |
| `GET /v1/stations/{id}` | Live bike/dock re-check for a single station |
| `GET /v1/directions` | Single-leg walking or cycling directions (used for mid-ride dropoff reroutes) |

## Repository layout

```text
chidock/
├── mobile/                 React Native (Expo) iOS app (iPhone-only, iOS 26+)
├── services/
│   ├── api/                Fastify API service (Cloud Run, read-only DB access)
│   └── refresh-job/        Divvy GBFS 2.3 refresh service (Cloud Run, internal)
├── packages/shared/        Shared GBFS schemas, feed merge, station selection, and DB helpers
├── db/                     Idempotent PostGIS schema and local Docker Postgres helper
├── e2e/                    Dev-only deployed end-to-end verification suite
├── terraform/              Google Cloud & GitHub infrastructure (bootstrap, ops, dev, prod, github)
├── scripts/                CI checks, Terraform checks, and dev deployment helpers
└── docs/                   Product spec, architecture, design screens, OpenAPI, and runbooks
```

## Getting started

### Prerequisites

- **Backend & shared packages:** Node.js 24+, `pnpm` 11 (`corepack enable`), and Docker (for local PostGIS)
- **iOS app (optional, macOS only):** Xcode with an iOS 26+ simulator runtime, CocoaPods, and Watchman — no Apple Developer account or cloud credentials are needed for simulator builds

### Run the backend locally

Start a local PostGIS container, pull a live Divvy station snapshot, and boot the API with the built-in fake maps provider:

```sh
pnpm install
pnpm db:up                              # Start local PostGIS (Docker) and apply db/schema.sql
pnpm job:run                            # Fetch live Divvy GBFS 2.3 feeds into Postgres
APP_CHECK_ENFORCED=false pnpm dev:api   # Start Fastify API on http://localhost:8080
```

Verify the API is up in a second terminal:

```sh
curl http://localhost:8080/health
pnpm postman                            # Run the full local Postman test collection
```

### Run the iOS app in the simulator

After the one-time Xcode and CocoaPods setup described in [`mobile/README.md`](mobile/README.md):

```sh
pnpm install
pnpm ios                                # Prebuild native project, build, and launch in iOS Simulator
```

For daily JS/TS development with Fast Refresh once the dev client is installed, run `pnpm mobile`. See [`mobile/README.md`](mobile/README.md) for Xcode debugging, Fast Refresh verification, and troubleshooting.

### Common commands

| Command | Description |
| --- | --- |
| `pnpm run doctor` | Diagnose the local setup. Add `mobile`, `api` or `terraform` to focus on one area |
| `pnpm check` | Run local PR checks with isolated PostGIS and mocked Terraform. [Scope options](docs/agents/TESTING.md#local-checks) include `mobile`, `api`, `terraform` and `--changed` |
| `pnpm db:test` | Start disposable PostGIS, run integration tests and stop the container |
| `pnpm plan:new "Title"` | Scaffold a [plan](docs/exec-plans/PLANS.md) and index row. Use `--frontend` before the title for iOS |
| `pnpm test` | Run unit tests across all workspaces (Vitest and Jest) |
| `pnpm test:integration` | Run integration tests against an already running test database |
| `pnpm typecheck` | Type-check every workspace package |
| `pnpm lint` | Run ESLint and Prettier checks |
| `pnpm api:sync` | Regenerate OpenAPI and the mobile client types |
| `pnpm db:psql` / `pnpm db:down` | Open a `psql` shell or delete the local PostGIS container |

## Documentation

| Guide | What's inside |
| --- | --- |
| [`docs/WORKFLOW.md`](docs/WORKFLOW.md) | One-page reminder of what to ask agents for, which commands to run and what only a person does |
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | Product goals, rider flows, edge cases, and v1.1+ roadmap |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System diagrams, request and refresh sequences, data model, and failure modes |
| [`docs/TECHNICAL_DECISIONS.md`](docs/TECHNICAL_DECISIONS.md) | Architecture and engineering decision log |
| [`docs/DIVVY_API.md`](docs/DIVVY_API.md) | Divvy GBFS 2.3 endpoints and live-verified payload samples |
| [`docs/design/README.md`](docs/design/README.md) | Complete 20-screen iOS visual design spec, palette, and tokens |
| [`mobile/README.md`](mobile/README.md) | iOS app architecture, Mac setup, Fast Refresh, and simulator troubleshooting |
| [`terraform/README.md`](terraform/README.md) | Google Cloud environments, Terraform apply workflow, verification, and rollback |
| [`services/api/postman/README.md`](services/api/postman/README.md) | Running the Postman collection against local or dev |

---

<sub>Station availability is powered by Chicago's public Divvy <a href="https://gbfs.lyft.com/gbfs/2.3/chi/gbfs.json">GBFS 2.3</a> feeds. ChiDock is an independent project and is not affiliated with or endorsed by Divvy or Lyft.</sub>
