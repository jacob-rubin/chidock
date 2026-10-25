# EP-02: Station refresh job

- **Depends on:** EP-01
- **Branch:** `codex/ep-02-refresh-job`
- **Owns:** `services/refresh-job/**`
- **May also edit:** nothing else
- **Human steps:** No

## Purpose / Big Picture

The refresh job keeps ChiDock's station data current. Each run:

1. Downloads Divvy's two GBFS feeds.
2. Merges them into one compact snapshot.
3. Overwrites the Firestore document `stations/latest` and adds a timestamped history copy under `snapshots/`.
4. Exits.

In production, Cloud Scheduler starts it every minute as a Cloud Run job (set up in EP-07). If anything is wrong with Divvy's data, the run fails loudly and leaves the previous snapshot in place.

After this plan:

- `pnpm job:run` with `SNAPSHOT_WRITER=file` writes a real snapshot to a local file that the API (EP-03) can serve.
- Unit tests prove every failure path.
- An integration test against the Firestore emulator proves both documents are written in one batch, and that a failed run leaves `stations/latest` untouched.

## Progress

- [x] (2026-10-18 20:57Z) Fetched `origin`; EP-01 is `done` in the index (PR #5 merged, `e98dd90`). Created `codex/ep-02-refresh-job` from `origin/main`. Green baseline: `pnpm test` (shared 152, api 1, refresh-job 1), `pnpm typecheck`, and `pnpm lint` pass.
- [x] (2026-10-18 20:58Z) Added `@google-cloud/firestore@^9` (9.3.1) and `zod@^4` (4.6.7) to `@chidock/refresh-job`. Installed Java 21 (`brew install openjdk@21`, 21.0.12.1) for the emulator; replaced later by Temurin (see the last Progress entry).
- [x] (2026-10-18 20:59Z) Config (`src/config.ts`), structured logger (`src/log.ts`), and `RefreshError` (`src/errors.ts`). Red: 15/15 fail on the `Not implemented` stubs. Green: 15/15 pass.
- [x] (2026-10-18 21:00Z) Feed fetching (`src/fetchFeeds.ts`). Red: 13/13 fail. Green: 12/13, then 13/13 after fixing a bug in the timeout test's fake fetch (see Surprises).
- [x] (2026-10-18 21:01Z) Core run logic (`src/run.ts`) with the `SnapshotWriter` interface (`src/writers/types.ts`). Red: 13/13 fail. Green: 13/13 pass.
- [x] (2026-10-18 21:03Z) File and Firestore writers (`src/writers/file.ts`, `src/writers/firestore.ts`). The first run failed at import, not on behavior (see Surprises), so `vitest.config.ts` was fixed first. Red: 4/6 fail. The other 2 already held: the rename-failure test passes because the stub throws, and `close` is a no-op. Green: 6/6 pass.
- [x] (2026-10-18 21:04Z) Entry point (`src/main.ts`); deleted the EP-00 placeholder test and code. Red: 12/12 fail. Green: 12/12 pass; package total 59/59 across 6 files.
- [x] (2026-10-18 21:05Z) Integration test (`test/integration/firestore.int.test.ts`), `vitest.integration.config.ts`, and the `test:integration` script: 3/3 pass under the emulator. Mutation check: with the `snapshots/` `set` removed from the writer, 3/3 fail (`expected [] to deeply equal [ '2026-10-13T00:35:00Z' ]`). Restored, 3/3 pass.
- [x] (2026-10-18 21:07Z) Validation: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:integration` exit 0. `dist/main.js` against `http://127.0.0.1:9` exits 1 with one ERROR line. Live `SNAPSHOT_WRITER=file pnpm job:run` wrote 2,074 stations (436,591 bytes). Set the index status to `done`.
- [x] (2026-10-18 21:09Z) Opened pull request https://github.com/jacob-rubin/chidock/pull/6.
- [x] (2026-10-18 22:10Z) Owner installed Java with `brew install --cask temurin` (Temurin 27, on `PATH` as `/usr/bin/java`); uninstalled Homebrew's `openjdk@21`. `pnpm test:integration` passes 3/3 on Temurin 27 with no `PATH` change.
- [x] (2026-10-25 01:22Z) Replaced string-literal union types with string enums, per the new `AGENTS.md` rule: `RefreshReason`, `FeedName`, `Severity`, `SnapshotWriterKind`, `FeedConfigKey` (the `FeedConfig` key list), and `@chidock/shared`'s `StationMode` and `SelectionWarning`. Green baseline first: shared 152, api 1, refresh-job 59. Red: 8 new enum-value tests fail (`expected undefined to deeply equal …`, `expected undefined to be defined`). Green: shared 155, refresh-job 64, integration 3/3; lint, typecheck, and build exit 0.

## Surprises & Discoveries

- Under Vitest, importing `@google-cloud/firestore` failed with `Cannot find module '.../@opentelemetry/api/build/esm/baggage/utils' imported from .../@opentelemetry/api/build/esm/index.js`. The EP-00 `vitest.config.ts` used Vite's `defaultServerConditions`, which include `module`. That condition makes `@opentelemetry/api` resolve to its bundler-only ESM build (extensionless imports, no `"type": "module"`), which Node cannot load. Plain `node` imports Firestore fine because Node ignores `module`. Fix: drop `module` from the SSR conditions (exported as `serverConditions` and reused by `vitest.integration.config.ts`). EP-03 will hit the same error in `services/api` once it imports Firestore.
- `pnpm install` still needs `--config.engine-strict=false` on Node 26, as EP-01 recorded (`superstatic` from `firebase-tools` declares `20 || 22 || 24`). No repo change; it needs a root-config fix.
- Homebrew's `openjdk@21` formula is keg-only, so `java` was not on `PATH` (`/usr/bin/java` reported "Unable to locate a Java Runtime") and early integration runs needed `export PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH`. The owner then installed `brew install --cask temurin`, which registers a system JDK that `/usr/bin/java` finds. The formula was uninstalled.
- Under the emulator, the first Firestore call takes about 3 s and prints `MetadataLookupWarning: received unexpected error = All promises were rejected code = ETIMEDOUT, ENOTFOUND`. The Google auth library probes the GCE metadata server, which does not exist locally. Harmless, and on Cloud Run the metadata server exists.
- The first green run of `fetchFeeds.test.ts` failed on "times out after fetchTimeoutMs". The bug was in the test: its fake fetch stored each call's signal in one shared variable, so the first request rejected with the second signal's still-undefined reason. With a per-call signal it passes, and the assertion is unchanged. Node's `AbortSignal.timeout` reason is a `DOMException` named `TimeoutError` that is `instanceof Error`.
- The live merged snapshot is 436,591 bytes for 2,074 stations (no unmatched or invalid records), in line with EP-01's 436,607 bytes and below the 900 KiB limit.

## Decision Log

- Decision: `fetchedAt` is stamped after both feeds have downloaded successfully. Rationale: it marks when the data was obtained. Date: 2026-10-13.
- Decision: use `@google-cloud/firestore` directly rather than `firebase-admin`. Rationale: the job only needs Firestore, and the plain client is smaller. Date: 2026-10-13.
- Decision: logs are single-line JSON on stdout with `severity` and `message` fields. Rationale: Cloud Logging parses these into structured entries, and EP-07's log-based metric matches `jsonPayload.event="snapshot_written"`. Date: 2026-10-13.
- Decision: add `zod@^4` as a direct dependency of `@chidock/refresh-job`. Rationale: the plan parses config with Zod, and pnpm only lets a package import its declared dependencies. Date: 2026-10-18.
- Decision: `RefreshError` lives in `src/errors.ts` and carries optional `feed` (`station_information` or `station_status`) and `httpStatus` properties. Its reasons are the plan's seven, plus `WRITE_FAILED` and `INVALID_CONFIG`. Rationale: `runRefresh` wraps writer errors as `RefreshError('WRITE_FAILED')`, so `main` maps every error with one `instanceof` check. Date: 2026-10-18.
- Decision: a config error is also a run failure: `loadConfig` throws `RefreshError('INVALID_CONFIG')`, and `main` logs it as `refresh_failed` and returns 1. The message lists only variable names and Zod's issue text, never values. Rationale: the plan did not cover config failures. Without this, a bad env would print a stack trace instead of the one JSON ERROR line EP-07 alerts on. Date: 2026-10-18.
- Decision: `FETCH_TIMEOUT_MS` must be all digits and positive. An empty `GCP_PROJECT_ID` counts as missing. Feed URLs must be `http` or `https`. Date: 2026-10-18.
- Decision: `main(deps)` returns the exit code, and only the direct-execution block sets `process.exitCode = await main()`. Rationale: tests can assert the code without changing the test runner's own exit code. Direct execution is detected by comparing the real paths of `process.argv[1]` and `import.meta.url` (`isEntryPoint`), which works for `node dist/main.js` and `tsx src/main.ts`. Date: 2026-10-18.
- Decision: if `writer.close()` fails, `main` logs a `WARNING` with `event: 'writer_close_failed'` and keeps the run's exit code. Rationale: after a committed write, the data is already in place, so the run should still count as a success. Date: 2026-10-18.
- Decision: network failures say `<feed> request timed out` when the error is a `TimeoutError`, and `<feed> request failed` otherwise. The cause's message is never logged, because undici's message can include the host. A body that fails mid-read is also `NETWORK`. A non-2xx body is cancelled unread. Date: 2026-10-18.
- Decision: the file writer's temp file is `.<basename>.<uuid>.tmp` in the target's directory and is deleted if the write or rename fails. The writer does not create missing directories. Date: 2026-10-18.
- Decision: `durationMs` is measured with `performance.now()`, not the injected clock, and rounded to whole milliseconds. Rationale: the injected clock is fixed in tests. Date: 2026-10-18.
- Decision: `services/refresh-job/vitest.config.ts` drops the `module` resolve condition for SSR (see Surprises). This file is inside **Owns**. Date: 2026-10-18.
- Decision: besides the plan's unit tests, add `config.test.ts`, `log.test.ts`, and a fake-client `FirestoreSnapshotWriter` unit test, so one batch with two `set`s and one `commit` is proven without Java. Shared fakes live in `test/helpers.ts`. Date: 2026-10-18.
- Decision: the integration test was written after the Firestore writer, whose behavior its unit test had already driven red-to-green. To show the integration test can fail, a mutation check removed the history-document `set` (3/3 failed), then restored it. Date: 2026-10-18.
- Decision: use the owner's Temurin cask (Java 27) for the Firestore emulator instead of the `openjdk@21` formula, which was uninstalled. Rationale: owner request; the emulator needs Java 21 or newer, and the cask is on `PATH` without changes. Date: 2026-10-18.
- Decision: fixed string sets are TypeScript string enums with PascalCase members, and their values stay the same (`SNAPSHOT_WRITER`, log `severity` and `reason`, and API strings are unchanged). Config parses with `z.enum(SnapshotWriterKind)`. `main`'s `UNEXPECTED` stays a literal because it is a log value, not a `RefreshReason`. Rationale: owner request, now a rule in `AGENTS.md`. This also edited paths outside **Owns**, on this branch per `AGENTS.md`: `AGENTS.md`, `packages/shared/src/selection.ts`, `packages/shared/src/index.ts` (enums are now value exports), their tests, the EP-01 type definitions, and EP-04's `selectStation` calls. Date: 2026-10-25.

## Outcomes & Retrospective

Completed 2026-10-18. `@chidock/refresh-job` now fetches both Divvy GBFS 2.3 feeds in parallel with a timeout and typed failures. It merges them with `@chidock/shared` and rejects empty, poorly matched, or oversized snapshots. It writes either `stations/latest` plus `snapshots/<id>` in one Firestore batch, or an atomically replaced local file. It exits 0 with a `snapshot_written` log line or 1 with a `refresh_failed` line. Unit tests (59, no network or Java) cover every failure path. The emulator integration test (3) proves both documents are written, `expireAt` is exactly 24 h after `fetchedAt`, and a failed run leaves `stations/latest` and the history unchanged. A live run against Divvy wrote 2,074 stations (436,591 bytes) in 219 ms.

Not done: nothing in scope. Outside this plan: the Node 26 `pnpm install` engine failure (root config), and EP-03's Vitest config will need the same `module` condition fix before it imports Firestore.

Lesson: Vite's default `module` condition can resolve dependencies differently from Node, so check that a new runtime dependency imports under Vitest before writing its tests.

## Context and Orientation

Read `docs/ARCHITECTURE.md` sections 4 and 6, and `docs/DIVVY_API.md` sections 2 to 6.

Terms:

- **Cloud Run job:** a container that runs to completion (no HTTP server). Exit code 0 means success; non-zero means the execution failed. EP-07 configures a 50-second task timeout and at most one retry.
- **Firestore:** Google's document database. A *batch* applies several writes atomically: all succeed or none do.
- **Firestore emulator:** a local Firestore started by `firebase emulators:exec`, which sets `FIRESTORE_EMULATOR_HOST` for the command it runs. The Firestore client library uses that variable automatically. Needs Java 21 or newer (`brew install --cask temurin`). The root `firebase.json` (EP-00) configures it on `127.0.0.1:8080`, and tests use the offline project ID `demo-chidock`.
- **TTL policy:** Firestore deletes documents whose `expireAt` timestamp has passed (configured by EP-07 on `snapshots.expireAt`; deletion can lag up to about 24 hours).

What exists:

- `services/refresh-job` is a shell from EP-00: `src/main.ts` placeholder, `test/placeholder.test.ts`, scripts `build`, `typecheck`, `test`, `start:local`, `start`.
- `@chidock/shared` (EP-01) provides `parseStationInformation`, `parseStationStatus`, `GbfsParseError`, `mergeFeeds`, `serializeSnapshot`, `snapshotDocumentId`, `defaultSnapshotFilePath`, and test fixtures `sampleStationInformationFeed` and `sampleStationStatusFeed` from `@chidock/shared/testing`.

Feed URLs (Divvy, public, no auth; GBFS 2.3 only, per `docs/TECHNICAL_DECISIONS.md` TD-21; the shared parsers reject any other version):

- `https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json`
- `https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json`

## Plan of Work

1. **Config (`src/config.ts`).** Parse `process.env` with Zod into `JobConfig`:

   | Variable | Default | Notes |
   | --- | --- | --- |
   | `SNAPSHOT_WRITER` | `firestore` | `firestore` or `file` |
   | `GCP_PROJECT_ID` | — | Required when the writer is `firestore` |
   | `SNAPSHOT_FILE` | `defaultSnapshotFilePath()` | Used by the `file` writer |
   | `GBFS_STATION_INFORMATION_URL` | Divvy URL above | |
   | `GBFS_STATION_STATUS_URL` | Divvy URL above | |
   | `FETCH_TIMEOUT_MS` | 15000 | Positive integer |

2. **Logger (`src/log.ts`).** `log(severity: Severity, message: string, fields?: Record<string, unknown>)`, where `Severity` is a string enum of `INFO`, `WARNING`, and `ERROR`, writes one JSON line: `{ severity, message, ...fields }`. Never log response bodies or headers.

3. **Fetching (`src/fetchFeeds.ts`).** `fetchFeeds(config, fetchImpl = globalThis.fetch)`:
   - Requests both URLs in parallel, each with `signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)` and headers `accept: application/json` and `user-agent: chidock-refresh-job`.
   - Throws `RefreshError` with `reason`:
     - `HTTP_STATUS`: non-2xx; include the status and which feed.
     - `NETWORK`: fetch rejected or timed out.
     - `INVALID_JSON`: the body does not parse.
     - `INVALID_SHAPE`: `GbfsParseError` from the shared parsers.
   - Returns `{ info, status }` (parsed results).

4. **Run (`src/run.ts`).** `runRefresh({ config, fetchImpl, writer, now }): Promise<RefreshResult>`:
   1. `fetchFeeds`.
   2. `fetchedAt = now()`.
   3. `mergeFeeds(info, status, fetchedAt)`.
   4. If `snapshot.stationCount === 0`, throw `RefreshError('EMPTY_SNAPSHOT')`. If `stationCount < 0.5 * stats.infoCount`, throw `RefreshError('TOO_FEW_MATCHED')`.
   5. `bytes = Buffer.byteLength(serializeSnapshot(snapshot))`. If `bytes > 900 * 1024`, throw `RefreshError('SNAPSHOT_TOO_LARGE')`. (Firestore's document limit is 1 MiB; the observed size is about 437 KB.)
   6. `await writer.write(snapshot)`.
   7. Return `{ stationCount, bytes, fetchedAt, stats, durationMs }`.

   Nothing is written unless every check passes.

5. **Writers (`src/writers/`).** Interface `SnapshotWriter { write(snapshot: Snapshot): Promise<void>; close(): Promise<void> }`.
   - `FirestoreSnapshotWriter(firestore: Firestore)`: one `firestore.batch()` that `set`s:
     - `stations/latest`: `{ schemaVersion, fetchedAt: Timestamp.fromDate(fetchedAt), feedLastUpdated, stationCount, stations }`
     - `snapshots/{snapshotDocumentId(fetchedAt)}`: the same fields plus `expireAt: Timestamp.fromDate(fetchedAt + 24 h)`

     Then `commit()`. `close()` calls `firestore.terminate()` so the process can exit.
   - `FileSnapshotWriter(path)`: writes `serializeSnapshot(snapshot)` to a temp file in the same directory, then renames it over `path` (atomic replace). `close()` is a no-op.

6. **Entry point (`src/main.ts`).** Load config, then build the writer (`new Firestore({ projectId })` for `firestore`). Call `runRefresh`:
   - On success, log `INFO` with `message: 'snapshot written'`, `event: 'snapshot_written'`, `stationCount`, `bytes`, `fetchedAt` (ISO), `durationMs`, and the merge stats, then set `process.exitCode = 0`.
   - On failure, log `ERROR` with `message`, `event: 'refresh_failed'`, and `reason` (the `RefreshError` reason, or `WRITE_FAILED` for writer errors, or `UNEXPECTED`), then set `process.exitCode = 1`.
   - Always `await writer.close()`.
   - Only call `main()` when the file is executed directly, so tests can import it without running it.

7. **Scripts (`services/refresh-job/package.json`).** Keep `build`, `typecheck`, `test`, `start`, and `start:local`. Add:

   ```
   test:integration: firebase --config ../../firebase.json emulators:exec --only firestore --project demo-chidock "vitest run --config vitest.integration.config.ts"
   ```

   Add `vitest.integration.config.ts` (same resolve conditions as `vitest.config.ts`, `include: ['test/integration/**/*.int.test.ts']`, `testTimeout: 30000`).

8. **Tests.** Delete `test/placeholder.test.ts` and the placeholder code in `src/main.ts`.
   - Unit tests in `test/` (fake `fetchImpl` serving the shared sample feeds; fake writer that records calls):
     - `fetchFeeds.test.ts`
     - `run.test.ts`
     - `writers.test.ts` (file writer in a temp dir)
     - `main.test.ts` (exit code and log line via an injected stdout)
   - Integration tests in `test/integration/firestore.int.test.ts` (described under Validation).

## Concrete Steps

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-02-refresh-job
pnpm --filter @chidock/refresh-job add @google-cloud/firestore
# implement
pnpm --filter @chidock/refresh-job test
java -version                     # must be 21+; otherwise: brew install --cask temurin
pnpm --filter @chidock/refresh-job test:integration
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Optional live check (needs outbound network; Divvy is public, no credentials):

```sh
SNAPSHOT_WRITER=file pnpm job:run
```

Expected: one JSON log line with `"event":"snapshot_written"` and `"stationCount"` around 2,000, and the file at `$TMPDIR/chidock-snapshot.json` (macOS) or `/tmp/chidock-snapshot.json` (Linux). If the sandbox blocks network, skip it and note that in Artifacts.

## Validation and Acceptance

1. **Unit tests** exist and pass for:
   - Success: the writer receives a snapshot with the expected `stationCount`. The result contains `bytes`, and `fetchedAt` equals the injected clock.
   - HTTP 500 on either feed gives `HTTP_STATUS`; a rejected fetch gives `NETWORK`; an aborted fetch (timeout) gives `NETWORK`.
   - A non-JSON body gives `INVALID_JSON`; `{ "data": {} }` gives `INVALID_SHAPE`.
   - Empty station arrays give `EMPTY_SNAPSHOT`; fewer than half matched gives `TOO_FEW_MATCHED`.
   - A synthetic snapshot over 900 KiB (for example stations with long names) gives `SNAPSHOT_TOO_LARGE`, and the writer is never called.
   - Any failure means the writer's `write` is never called.
   - `main`: success logs `event: snapshot_written` and exit code 0; failure logs `severity: ERROR`, `event: refresh_failed`, a `reason`, and exit code 1. `close()` is called in both cases.
   - The file writer creates the file atomically and `parseSnapshot(readFile(path))` round-trips.
2. **Integration test** passes under the Firestore emulator (`pnpm --filter @chidock/refresh-job test:integration`):
   - A successful run creates `stations/latest` with `stationCount` equal to the number of stations and a `fetchedAt` Timestamp.
   - It also creates `snapshots/<id>` with the same data plus `expireAt` exactly 24 hours after `fetchedAt`.
   - A second run with a failing feed leaves `stations/latest` byte-for-byte unchanged (compare `fetchedAt` and `stationCount`) and adds no new snapshot.
3. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` exit 0. `node services/refresh-job/dist/main.js` with `SNAPSHOT_WRITER=file` and `GBFS_*` URLs pointing at an unreachable host (`http://127.0.0.1:9`) exits with code 1 and one ERROR log line.

## Idempotence and Recovery

Runs are idempotent: each overwrites `stations/latest` and adds a new history document keyed by second-precision time. If two runs overlap in the same second, the later write wins, which the spec allows. Tests use the in-memory emulator and temp directories, so re-running is safe. If the emulator fails to start, check that `java -version` reports 21 or newer and that port 8080 is free.

## Artifacts and Notes

Expected success log line (formatted here; it is one line in practice):

```json
{"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2066,"bytes":313402,"fetchedAt":"2026-10-14T15:02:07.311Z","durationMs":842,"stats":{"infoCount":2074,"statusCount":2074,"matched":2074,"unmatchedInfo":0,"unmatchedStatus":0,"invalidInfo":0,"invalidStatus":0}}
```

Expected failure log line:

```json
{"severity":"ERROR","message":"station_status returned HTTP 503","event":"refresh_failed","reason":"HTTP_STATUS"}
```

**Installed versions:** `@google-cloud/firestore` 9.3.1 (specifier `^9.3.1`) and `zod` 4.6.7 (`^4.6.7`). Toolchain unchanged from EP-00: TypeScript 6.0.3, Vitest 5.0.5, ESLint 9.39.5, Prettier 3.9.10, `firebase-tools` 15.34.0 (Firestore emulator `cloud-firestore-emulator-v1.22.0.jar`). Run with Node 26.11.1 and pnpm 11.25.0. The emulator ran first on OpenJDK 21.0.12.1 (Homebrew `openjdk@21`), then on Temurin 27+35 (`brew install --cask temurin`); both pass 3/3.

**Red/green evidence** (`services/refresh-job`, `npx vitest run <file>`):

```text
config + log    red 15/15 fail (Error: Not implemented; expected Error: Not implemented to be an instance of RefreshError)  green 15/15
fetchFeeds      red 13/13 fail (Not implemented)                       green 13/13 (after the timeout-test fix)
run             red 13/13 fail (Not implemented)                       green 13/13
writers         import error first (@opentelemetry/api ESM build); after the vitest.config.ts fix: red 4 failed | 2 passed  green 6/6
main            red 12/12 fail (Not implemented)                       green 12/12
integration     3/3 pass; mutation (no snapshots/ set): 3/3 fail "expected [] to deeply equal [ '2026-10-13T00:35:00Z' ]"; restored 3/3 pass
```

**Validation evidence** (2026-10-18, repo root):

```text
pnpm lint              -> exit 0 ("All matched files use Prettier code style!")
pnpm typecheck         -> exit 0 (shared, api, refresh-job)
pnpm test              -> exit 0
  packages/shared       Test Files 7 passed (7)  Tests 152 passed (152)
  services/refresh-job  Test Files 6 passed (6)  Tests 59 passed (59)
  services/api          Test Files 1 passed (1)  Tests 1 passed (1)
pnpm build             -> exit 0
pnpm test:integration  -> exit 0 (Temurin 27, no PATH change)
  services/refresh-job  Test Files 1 passed (1)  Tests 3 passed (3)  "Script exited successfully (code 0)"
```

Per-file unit tests: `config` 12, `log` 3, `fetchFeeds` 13, `run` 13, `writers` 6, `main` 12.

**Enum refactor** (2026-10-25). Red, before the enums existed:

```text
packages/shared      npx vitest run test/index.test.ts test/selection.test.ts  -> Tests 3 failed | 59 passed
  AssertionError: expected undefined to be defined (exports StationMode, exports SelectionWarning)
  AssertionError: expected undefined to deeply equal { Object (Pickup, Dropoff) }
services/refresh-job npx vitest run test/errors.test.ts test/config.test.ts test/log.test.ts test/fetchFeeds.test.ts -> Tests 5 failed | 28 passed
  AssertionError: expected undefined to deeply equal { …(9) }   (RefreshReason; likewise FeedName, Severity, SnapshotWriterKind, FeedConfigKey)
```

Green: `pnpm lint`, `pnpm typecheck`, and `pnpm build` exit 0. `pnpm test`: shared 155, api 1, refresh-job 64 (7 files; new `errors.test.ts` has 2). `pnpm test:integration`: 3/3. The emulator needs to run outside the Codex sandbox; inside it, it fails with "port taken". `dist/main.js` against `http://127.0.0.1:9` still prints `{"severity":"ERROR","message":"station_information request failed","event":"refresh_failed","reason":"NETWORK"}` and exits 1.

**Unreachable host** (`SNAPSHOT_WRITER=file GBFS_STATION_INFORMATION_URL=http://127.0.0.1:9/station_information.json GBFS_STATION_STATUS_URL=http://127.0.0.1:9/station_status.json node services/refresh-job/dist/main.js`): exit code 1, stdout is one line, stderr is empty, no snapshot file is written:

```json
{"severity":"ERROR","message":"station_information request failed","event":"refresh_failed","reason":"NETWORK"}
```

**Missing project ID** (`SNAPSHOT_WRITER=firestore node services/refresh-job/dist/main.js`): exit code 1:

```json
{"severity":"ERROR","message":"invalid configuration: GCP_PROJECT_ID: required when SNAPSHOT_WRITER is firestore","event":"refresh_failed","reason":"INVALID_CONFIG"}
```

**Live check** (`SNAPSHOT_WRITER=file pnpm job:run`, 2026-10-18): exit code 0. The file at `$TMPDIR/chidock-snapshot.json` is 436,591 bytes, and `parseSnapshot` reads it back with 2,074 stations:

```json
{"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2074,"bytes":436591,"fetchedAt":"2026-10-18T21:06:55.357Z","durationMs":219,"stats":{"infoCount":2074,"statusCount":2074,"matched":2074,"unmatchedInfo":0,"unmatchedStatus":0,"invalidInfo":0,"invalidStatus":0}}
```

## Interfaces and Dependencies

- **Depends on:** EP-01 (`@chidock/shared` and `@chidock/shared/testing` exports), EP-00 (scripts, `firebase.json`, root `firebase-tools`).
- **Libraries:** `@google-cloud/firestore` `^9` and `zod` `^4`.
- **Modules in `services/refresh-job/src`:**
  - `config.ts`: `loadConfig(env?): JobConfig`, where `JobConfig` has `snapshotWriter` (`SnapshotWriterKind` enum: `firestore` or `file`), `gcpProjectId`, `snapshotFile`, `stationInformationUrl`, `stationStatusUrl`, and `fetchTimeoutMs`. Also exports `DEFAULT_*` constants.
  - `errors.ts`: `RefreshError` with `reason: RefreshReason`, `feed?: FeedName`, and `httpStatus?`. `RefreshReason` is a string enum of `INVALID_CONFIG`, `HTTP_STATUS`, `NETWORK`, `INVALID_JSON`, `INVALID_SHAPE`, `EMPTY_SNAPSHOT`, `TOO_FEW_MATCHED`, `SNAPSHOT_TOO_LARGE`, and `WRITE_FAILED`. `FeedName` is a string enum of `station_information` and `station_status`. `main` logs `UNEXPECTED` for any other error.
  - `log.ts`: `Severity` enum, `createLogger(sink?)`, and `log(severity, message, fields?)`.
  - `fetchFeeds.ts`: `fetchFeeds(config: FeedConfig, fetchImpl?)` returns `{ info, status }`. `FeedConfig` is `Pick<JobConfig, FeedConfigKey>`.
  - `run.ts`: `runRefresh({ config, writer, fetchImpl?, now? })` returns `RefreshResult`. Also exports `MAX_SNAPSHOT_BYTES` (921,600) and `MIN_MATCHED_RATIO` (0.5).
  - `writers/types.ts` (`SnapshotWriter`), `writers/file.ts` (`FileSnapshotWriter`), and `writers/firestore.ts` (`FirestoreSnapshotWriter`, `SNAPSHOT_TTL_MS`).
  - `main.ts`: `main(deps?)` returns the exit code; also exports `createWriter(config)` and `isEntryPoint(moduleUrl, argv1)`.
- **Runtime contract used by EP-05 and EP-07:**
  - Entry point `dist/main.js` (`node dist/main.js`); no HTTP port.
  - Environment variables: `SNAPSHOT_WRITER` (`firestore` in the cloud), `GCP_PROJECT_ID`, `SNAPSHOT_FILE`, `GBFS_STATION_INFORMATION_URL`, `GBFS_STATION_STATUS_URL`, `FETCH_TIMEOUT_MS`.
  - Exit code 0 on success, 1 on any failure.
  - Log event names: `snapshot_written` (INFO) and `refresh_failed` (ERROR, with `reason`). EP-07's log-based metric filters on `jsonPayload.event="snapshot_written"`. `writer_close_failed` (WARNING) can follow either line and does not change the exit code.
- **Firestore contract read by EP-03:**
  - `stations/latest` and `snapshots/{YYYY-MM-DDTHH:MM:SSZ}` with fields `schemaVersion` (1), `fetchedAt` (Timestamp), `feedLastUpdated` (number), `stationCount` (number), and `stations` (array of `CompactStation` maps).
  - Snapshots also have `expireAt` (Timestamp).
- **Local file contract read by EP-03:** `serializeSnapshot` JSON at `SNAPSHOT_FILE` (default `defaultSnapshotFilePath()`).
