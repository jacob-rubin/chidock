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

- [ ] Create the branch; confirm EP-01 is `done`.
- [ ] Add dependencies (`@google-cloud/firestore`).
- [ ] Config (`src/config.ts`) and structured logger (`src/log.ts`).
- [ ] Feed fetching with typed failures (`src/fetchFeeds.ts`).
- [ ] Core run logic (`src/run.ts`) using a `SnapshotWriter` interface.
- [ ] Firestore writer and file writer (`src/writers/`).
- [ ] Entry point (`src/main.ts`) with exit codes.
- [ ] Unit tests; integration test with the Firestore emulator.
- [ ] Remove EP-00 placeholder test; validation; index; pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: `fetchedAt` is stamped after both feeds have downloaded successfully. Rationale: it marks when the data was obtained. Date: 2026-10-13.
- Decision: use `@google-cloud/firestore` directly rather than `firebase-admin`. Rationale: the job only needs Firestore, and the plain client is smaller. Date: 2026-10-13.
- Decision: logs are single-line JSON on stdout with `severity` and `message` fields. Rationale: Cloud Logging parses these into structured entries, and EP-07's log-based metric matches `jsonPayload.event="snapshot_written"`. Date: 2026-10-13.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Read `docs/ARCHITECTURE.md` sections 4 and 6, and `docs/DIVVY_API.md` sections 2 to 6.

Terms:

- **Cloud Run job:** a container that runs to completion (no HTTP server). Exit code 0 means success; non-zero means the execution failed. EP-07 configures a 50-second task timeout and at most one retry.
- **Firestore:** Google's document database. A *batch* applies several writes atomically: all succeed or none do.
- **Firestore emulator:** a local Firestore started by `firebase emulators:exec`, which sets `FIRESTORE_EMULATOR_HOST` for the command it runs. The Firestore client library uses that variable automatically. Needs Java 21 (`brew install openjdk@21`). The root `firebase.json` (EP-00) configures it on `127.0.0.1:8080`, and tests use the offline project ID `demo-chidock`.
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

2. **Logger (`src/log.ts`).** `log(severity: 'INFO' | 'WARNING' | 'ERROR', message: string, fields?: Record<string, unknown>)` writes one JSON line: `{ severity, message, ...fields }`. Never log response bodies or headers.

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
java -version                     # must be 21+; otherwise: brew install openjdk@21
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

Runs are idempotent: each overwrites `stations/latest` and adds a new history document keyed by second-precision time. If two runs overlap in the same second, the later write wins, which the spec allows. Tests use the in-memory emulator and temp directories, so re-running is safe. If the emulator fails to start, check Java 21 and that port 8080 is free.

## Artifacts and Notes

Expected success log line (formatted here; it is one line in practice):

```json
{"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2066,"bytes":313402,"fetchedAt":"2026-10-14T15:02:07.311Z","durationMs":842,"stats":{"infoCount":2074,"statusCount":2074,"matched":2074,"unmatchedInfo":0,"unmatchedStatus":0,"invalidInfo":0,"invalidStatus":0}}
```

Expected failure log line:

```json
{"severity":"ERROR","message":"station_status returned HTTP 503","event":"refresh_failed","reason":"HTTP_STATUS"}
```

Record installed versions here.

## Interfaces and Dependencies

- **Depends on:** EP-01 (`@chidock/shared` and `@chidock/shared/testing` exports), EP-00 (scripts, `firebase.json`, root `firebase-tools`).
- **Library:** `@google-cloud/firestore` (latest).
- **Runtime contract used by EP-05 and EP-07:**
  - Entry point `dist/main.js` (`node dist/main.js`); no HTTP port.
  - Environment variables: `SNAPSHOT_WRITER` (`firestore` in the cloud), `GCP_PROJECT_ID`, `SNAPSHOT_FILE`, `GBFS_STATION_INFORMATION_URL`, `GBFS_STATION_STATUS_URL`, `FETCH_TIMEOUT_MS`.
  - Exit code 0 on success, 1 on any failure.
  - Log event names: `snapshot_written` (INFO) and `refresh_failed` (ERROR). EP-07's log-based metric filters on `jsonPayload.event="snapshot_written"`.
- **Firestore contract read by EP-03:**
  - `stations/latest` and `snapshots/{YYYY-MM-DDTHH:MM:SSZ}` with fields `schemaVersion` (1), `fetchedAt` (Timestamp), `feedLastUpdated` (number), `stationCount` (number), and `stations` (array of `CompactStation` maps).
  - Snapshots also have `expireAt` (Timestamp).
- **Local file contract read by EP-03:** `serializeSnapshot` JSON at `SNAPSHOT_FILE` (default `defaultSnapshotFilePath()`).
