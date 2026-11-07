# EP-11: Postman collection for local and dev API testing

- **Depends on:** EP-03, EP-04 (both done)
- **Branch:** `codex/ep-11-postman-collection`
- **Owns:** `services/api/postman/**`, `services/api/test/postman/**`, `docs/exec-plans/EP-11-postman-collection.md`, this plan's row in `docs/exec-plans/README.md`
- **May also edit:** `services/api/package.json` (two scripts; devDependencies `newman@^6` and `@types/newman@^5`); `services/api/tsconfig.json` (add `postman` to `include`); root `package.json` (one `postman` script); the commands table in `AGENTS.md`; `terraform/modules/environment/iam.tf` and `terraform/modules/environment/tests/iam.tftest.hcl` (one owner Token Creator binding and its test); the Verify section of `terraform/README.md`
- **Human steps:** Yes. The owner applies the Terraform grant, runs the collection against dev, and imports the files into the Postman app.

## Purpose / Big Picture

After this plan, the owner can test the ChiDock API by hand or from the terminal without writing requests from scratch. One Postman collection covers the health endpoint and all four `/v1` endpoints, with assertions on status codes and response shapes, including the main error cases. Two Postman environments point it at the local API (`http://localhost:8080`) or the deployed dev API.

The same collection runs in two ways:

- In the Postman app: import the collection and an environment, then send requests or use the Collection Runner.
- In the terminal: `pnpm postman` runs it against the local API, and `pnpm postman dev` runs it against dev. Each prints one `PASS` or `FAIL` line per request and exits 0 only when everything passed.

Dev requires a Firebase App Check token. This plan adds a Terraform-managed grant that lets the owner's Google account (`jacob.rubin18@gmail.com`) mint short-lived tokens as the environment's `appcheck-smoke` signer. The same grant fixes the `smoke` check in `terraform/scripts/verify-env.sh`, which currently fails for the owner (see Context and Orientation), so it also unblocks EP-08 step 6 for dev and step 10 for prod.

## Progress

- [ ] Confirm EP-03 and EP-04 are `done` in `docs/exec-plans/README.md`, then create `codex/ep-11-postman-collection` from an up-to-date `main`.
- [ ] Install `newman@^6` and `@types/newman@^5` as API dev dependencies; add the two package scripts, the root script, and `postman` to the API `tsconfig.json` include list.
- [ ] Collection and environment files: write `test/postman/collection.test.ts`, observe it fail against stub files (empty `item` array, empty environments), then write the real files and observe it pass.
- [ ] Runner logic in `postman/run.ts`: write `test/postman/run.test.ts`, observe it fail against exported stubs that throw `Error('Not implemented')`, implement, and observe it pass.
- [ ] Entry scripts `postman/cli.ts` and `postman/token.ts`.
- [ ] In-process collection run: write `test/postman/collectionRun.test.ts`, observe it fail while a stub collection request asserts the wrong status, then confirm it passes with the real collection. If the sandbox blocks binding a port, record that and rely on CI.
- [ ] Terraform owner grant: add the `iam.tftest.hcl` assertion, observe it fail against a stub binding with a placeholder member, set the real member, and observe all module tests pass.
- [ ] Docs: `services/api/postman/README.md`, the `AGENTS.md` commands row, and the `terraform/README.md` Verify credentials paragraph.
- [ ] Run every check in Validation and Acceptance, including a manual local `pnpm postman` against a live file snapshot; record evidence in Artifacts and Notes.
- [ ] Set the index status to `in progress` (human steps remain); with the owner's approval, commit, push, and open the pull request.
- [ ] (Human) Apply the grant, run `pnpm postman dev`, rerun `verify-env.sh dev`, import into the Postman app; then record results and set the status to `done`.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: The runner uses Newman, Postman's command-line collection runner, as a Node library so one collection serves both the Postman app and the terminal. Rationale: owner choice; the library API lets the runner pass the App Check token in memory and control output. Date: 2026-11-07.
- Decision: Built-in Newman reporters are turned off, and the runner prints its own `PASS`/`FAIL` lines. Rationale: Newman's CLI reporter prints full request URLs, which carry coordinates and search text; `docs/agents/GUARDRAILS.md` forbids logging them. Date: 2026-11-07.
- Decision: Support local and dev targets; local keeps App Check off. Rationale: owner choice; local App Check would need a real token for a project the local API does not belong to. Date: 2026-11-07.
- Decision: Grant `roles/iam.serviceAccountTokenCreator` on each environment's `appcheck-smoke` account to the hardcoded member `user:jacob.rubin18@gmail.com` in `terraform/modules/environment/iam.tf`, as a separate resource. Rationale: owner choice over a configurable input; the shared module applies it to dev and prod, and leaving the existing `deployer`/`self` map unchanged keeps its test intact. This edits EP-07's module under **May also edit**. Date: 2026-11-07.
- Decision: Reuse `mintAppCheckToken` from `services/api/scripts/smoke/appCheck.ts` (EP-05) by import, without editing it. Rationale: it already impersonates the signer from the caller's application default credentials and exchanges a custom token for an App Check token. Date: 2026-11-07.
- Decision: The plan depends only on EP-03 and EP-04 even though the dev target needs a deployed dev API. Rationale: EP-05, EP-07, and EP-08 are `in progress` only for human steps; EP-08 step 5 already deployed dev and passed smoke checks (deploy-dev run 42336375962). Date: 2026-11-07.
- Decision: The red step for the Terraform grant uses a stub binding with the placeholder member `user:placeholder@example.com`. Rationale: an assertion that references an undeclared resource fails Terraform validation, which is a setup error under `docs/agents/TESTING.md`, not a failing assertion. Date: 2026-11-07.
- Decision: Commit fixed public landmarks (the Loop at `41.8781,-87.6298`, Navy Pier at `41.8916,-87.6094`) and the place query `Union Station` in the collection. Rationale: they are test inputs, not user data; the smoke test and the API's default `near` already use the Loop. Date: 2026-11-07.

## Outcomes & Retrospective

Not started.

## Context and Orientation

ChiDock's API is a Fastify service in `services/api`. Its routes, from `docs/api/openapi.json`:

| Route | Query | Notes |
| --- | --- | --- |
| `GET /health` | none | Unauthenticated; returns `{ ok: true, version }` |
| `GET /v1/stations/nearby` | `lat`, `lng`, `mode` (`pickup` or `dropoff`), optional `min`, `limit` | Returns `{ stations, snapshot }` |
| `GET /v1/stations/{id}` | optional `mode`, `min` | Returns `{ station, snapshot }`; unknown id is 404 `STATION_NOT_FOUND` |
| `GET /v1/trip` | `from` and `to` as `lat,lng`, optional `minBikes`, `minDocks` | Returns a `Trip` with `outcome`, `pickup`, `dropoff`, `legs`, `totals`, `warnings`, `snapshot` |
| `GET /v1/places/search` | `q` (2 to 100 characters), optional `near` | Returns `{ places }` |

Errors use `{ error: { code, message } }`; bad input is 400 `VALIDATION_ERROR`.

**App Check** is Firebase's check that a request comes from the real iOS app. Every `/v1` route requires the header `X-Firebase-AppCheck` unless the API runs with `APP_CHECK_ENFORCED=false` (TD-14 in `docs/TECHNICAL_DECISIONS.md`). A missing header returns 401 `APP_CHECK_REQUIRED`. Cloud Run refuses to start with enforcement off. `/v1` also has a rate limit of 60 requests per minute per client IP, checked before App Check.

**Running locally.** `SNAPSHOT_WRITER=file pnpm job:run` fetches the live Divvy feeds and writes a station snapshot to `chidock-snapshot.json` in the OS temp directory. `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api` serves it on port 8080. The default maps provider is `fake` (`services/api/src/maps/fake.ts`): place search matches names from `services/api/src/maps/places.fixture.ts` (which includes "Chicago Union Station" and "Navy Pier"), and directions are straight lines. Dev also runs the fake provider until EP-09.

**Minting a dev token.** `mintAppCheckToken(config: AppCheckMintConfig): Promise<string>` in `services/api/scripts/smoke/appCheck.ts` takes `{ appId, projectId, serviceAccount }`. It uses the caller's application default credentials (ADC, set by `gcloud auth application-default login`) to impersonate `serviceAccount`, signs a Firebase custom token as that account, and exchanges it for an App Check token. Firebase's default App Check token lifetime is one hour. Impersonation needs `roles/iam.serviceAccountTokenCreator` on the signer. On 2026-11-07, a read-only `gcloud iam service-accounts get-iam-policy` on `appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com` showed only the dev deployer and the signer itself hold it, so the owner's ADC cannot mint. `terraform/modules/environment/iam.tf` creates those two bindings in `google_service_account_iam_member.appcheck_smoke_token_creator`.

Dev values for the Postman environment:

| Name | Value | Source |
| --- | --- | --- |
| API URL | `https://chidock-api-3ywymqha3a-uc.a.run.app` | `gcloud run services describe chidock-api --region us-central1 --project chidock-dev-ef32 --format='value(status.url)'` (2026-11-07) |
| Project | `chidock-dev-ef32` | Actions variable `GCP_DEV_PROJECT_ID` |
| Firebase iOS app ID | `1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc` | Actions variable `FIREBASE_DEV_IOS_APP_ID` |
| Signer | `appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com` | Actions variable `GCP_DEV_APPCHECK_SIGNER_SA` |

None of these is a secret. Test helpers in `services/api/test/helpers.ts` provide `InMemorySnapshotStore`, `StaticAppCheckVerifier`, `VALID_TOKEN`, and `testStations()` (stations around `LOOP` from `@chidock/shared/testing`). `buildApp(deps: AppDeps)` in `services/api/src/app.ts` builds the app without listening.

## Plan of Work

**Dependencies and scripts.** Run `pnpm --filter @chidock/api add -D newman@^6 @types/newman@^5`. In `services/api/package.json` add `"postman": "node --conditions=@chidock/source --import tsx postman/cli.ts"` and `"appcheck-token": "node --conditions=@chidock/source --import tsx postman/token.ts"`. In root `package.json` add `"postman": "pnpm --filter @chidock/api run postman"`; pnpm appends extra arguments, so `pnpm postman dev` passes `dev`. Add `"postman"` to the API `tsconfig.json` `include` so type checking and ESLint cover it.

**Collection** (`services/api/postman/chidock-api.postman_collection.json`, schema `https://schema.getpostman.com/json/collection/v2.1.0/collection.json`, name `ChiDock API`, formatted by Prettier). Collection variables: `centerLat=41.8781`, `centerLng=-87.6298`, `destLat=41.8916`, `destLng=-87.6094`. A collection-level pre-request script adds the App Check header to `/v1` requests when `appCheckToken` is non-empty (see Artifacts). Requests, flat and in this order, each with at least one `pm.test`:

1. `Health`: `GET {{baseUrl}}/health`; 200, `ok === true`, `version` is a string.
2. `Nearby pickup`: `/v1/stations/nearby?lat={{centerLat}}&lng={{centerLng}}&mode=pickup`; 200, `stations` has at least one entry, `snapshot` is an object; sets the environment variable `stationId` to `stations[0].id`.
3. `Nearby dropoff`: same with `mode=dropoff`; 200, at least one station.
4. `Station by id`: `/v1/stations/{{stationId}}?mode=pickup`; 200, `station.id` equals `stationId`.
5. `Unknown station`: `/v1/stations/does-not-exist?mode=pickup`; 404, `error.code === "STATION_NOT_FOUND"`.
6. `Nearby missing mode`: `/v1/stations/nearby?lat={{centerLat}}&lng={{centerLng}}`; 400, `VALIDATION_ERROR`.
7. `Trip`: `/v1/trip?from={{centerLat}},{{centerLng}}&to={{destLat}},{{destLng}}`; 200, `outcome` is a string, and the body has `pickup` and `dropoff` keys (they are `null` when the outcome is `walk_instead`).
8. `Trip bad from`: `/v1/trip?from=abc&to={{destLat}},{{destLng}}`; 400, `VALIDATION_ERROR`.
9. `Place search`: `/v1/places/search?q=Union%20Station`; 200, `places` is an array with at least one entry.
10. `Place search too short`: `/v1/places/search?q=a`; 400, `VALIDATION_ERROR`.
11. `No App Check token`: an item pre-request script removes `X-Firebase-AppCheck`; `/v1/stations/nearby?lat={{centerLat}}&lng={{centerLng}}&mode=pickup`; when `appCheckEnforced` is `"true"`, 401 with `APP_CHECK_REQUIRED`, otherwise 200.

**Environments** (`services/api/postman/local.postman_environment.json` named `ChiDock local`, and `dev.postman_environment.json` named `ChiDock dev`). Local: `baseUrl=http://localhost:8080`, `appCheckEnforced=false`, `appCheckToken` empty (type `secret`). Dev: `baseUrl` is the dev API URL from Context, `appCheckEnforced=true`, `projectId`, `firebaseAppId`, and `signerServiceAccount` from the Context table, and `appCheckToken` empty (type `secret`). Committed files never contain a token.

**Runner logic** (`services/api/postman/run.ts`), with injectable dependencies so tests need no network:

- `enum PostmanTarget { Local = 'local', Dev = 'dev' }` and `parseTarget(arg: string | undefined): PostmanTarget`; no argument means local, anything else throws `Unknown target`.
- `resolveRunConfig(target, env)` reads the target's environment file and returns the collection path, environment path, `envVar` overrides (`baseUrl` from `API_URL` when set), and, for dev, the `AppCheckMintConfig` built from `firebaseAppId`, `projectId`, and `signerServiceAccount`.
- `runPostman(target, env, deps): Promise<number>` mints for dev through `deps.mint` (default `mintAppCheckToken`) and appends `{ key: 'appCheckToken', value: token }` to `envVar`. It calls `deps.newmanRun` (default `newman.run`) with `reporters: []`. It writes lines through `deps.write` from Newman's `request`, `assertion`, and `done` events:
  - `PASS <request name> (<status code>)` when all of a request's assertions passed;
  - `FAIL <request name>: <assertion name>` for each failed assertion;
  - `FAIL <request name>: request failed (<error code>)` when the HTTP request itself errored;
  - final line `postman <target>: <n> requests, <m> assertions, <f> failed`.
  It returns 0 only when the executed request count equals the collection's item count and nothing failed, otherwise 1. A mint error writes `FAIL app-check-token` and returns 1 before Newman runs. Output never includes URLs, coordinates, query text, tokens, or raw error messages.
- `writeToken(env, deps): Promise<number>` for the token helper: when `deps.isTTY` is true it writes `Refusing to print a token to a terminal; pipe it, for example to pbcopy` to stderr and returns 1; otherwise it mints with the dev config and writes only the token and a newline to stdout. A mint failure writes `FAIL app-check-token` to stderr and returns 1.

**Entry scripts.** `postman/cli.ts` sets `process.exitCode` from `runPostman(parseTarget(process.argv[2]), process.env, defaults)`. `postman/token.ts` sets it from `writeToken(process.env, { isTTY: process.stdout.isTTY, ... })`.

**Terraform grant.** Add to `terraform/modules/environment/iam.tf` next to the existing signer bindings:

```hcl
# Lets the owner mint App Check tokens locally (Postman, verify-env.sh smoke).
resource "google_service_account_iam_member" "appcheck_smoke_owner_token_creator" {
  service_account_id = google_service_account.appcheck_smoke.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "user:jacob.rubin18@gmail.com"
}
```

Add to the `scopes_appcheck_smoke_signer` run in `tests/iam.tftest.hcl` an assertion that the binding's `service_account_id` is the signer's `name`, its role is Token Creator, and its member is `user:jacob.rubin18@gmail.com`, with error message `Only the owner may impersonate the signer as a person.` Keep the existing `deployer`/`self` assertion unchanged. In `terraform/README.md` Verify, replace the "arrange a narrowly scoped, Terraform-managed grant" sentence with one naming `appcheck_smoke_owner_token_creator` as that grant, and say other people need their own Terraform change.

**Docs.** `services/api/postman/README.md` explains: importing the collection and both environments into the Postman app (File, Import, choose the three files) and selecting an environment; the local three-command flow; running `pnpm postman` and `pnpm postman dev`; the app's dev token flow (`pnpm --filter @chidock/api appcheck-token | pbcopy`, paste into the `appCheckToken` current value, mint again after an hour); and that more than five full runs a minute can hit the 60-request rate limit and return 429. Add an `AGENTS.md` commands row: `pnpm postman`, "Run the Postman collection against the local API (`pnpm postman dev` for dev)".

## Concrete Steps

Run from the repository root unless noted.

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-11-postman-collection
pnpm --filter @chidock/api add -D newman@^6 @types/newman@^5
```

Red and green for each test file (in `services/api`):

```sh
pnpm exec vitest run test/postman/collection.test.ts
pnpm exec vitest run test/postman/run.test.ts
pnpm exec vitest run test/postman/collectionRun.test.ts
```

Expected: failing assertions against the stubs (for example `expected [] to deeply equal [ 'Health', ... ]` and `Error: Not implemented`), then all tests passing.

Terraform (in `terraform/modules/environment`):

```sh
terraform init -backend=false
terraform test -filter=tests/iam.tftest.hcl
```

Expected with the stub member: `Error: Test assertion failed ... Only the owner may impersonate the signer as a person.` After the fix: `Success!` with no failures.

Manual local run (three terminals):

```sh
SNAPSHOT_WRITER=file pnpm job:run
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
pnpm postman
```

Expected: eleven `PASS` lines and `postman local: 11 requests, <m> assertions, 0 failed`, exit 0.

**Human steps** (owner only; agents must not run these):

```sh
# After the PR merges, with ADC for jacob.rubin18@gmail.com:
git switch main && git pull --ff-only
./terraform-apply.sh                    # applies the owner grant in dev and prod
pnpm postman dev                        # expect 11 PASS lines, exit 0
terraform/scripts/verify-env.sh dev     # EP-08 step 6; smoke should now pass
```

Then import the collection and both environments into the Postman app and send `Health` and `Nearby pickup` with each environment.

## Validation and Acceptance

The plan is done when all of the following hold:

- `test/postman/collection.test.ts` passes. It checks the eleven request names in order, that every request has a `pm.test`, the collection variables, the local and dev environment values from Plan of Work, that `appCheckToken` is empty in both environments, and that no committed file contains a header value for `X-Firebase-AppCheck`.
- `test/postman/run.test.ts` passes. It covers target parsing, `API_URL` override, output lines and exit codes for passing, failing, errored, and missing requests, a fed-in event whose URL contains coordinates and a query never appearing in output, the dev token appearing only in `envVar` and never in output, `FAIL app-check-token` on mint failure, and the token helper's terminal refusal and token-only output.
- `test/postman/collectionRun.test.ts` passes. It builds the app with `buildApp`, `InMemorySnapshotStore` holding `testStations()` with `lastReported` set to now and `fetchedAt` now, listens on `127.0.0.1` port 0, and runs the real collection with `baseUrl`, center (`LOOP`), and destination (`offsetMeters(LOOP, 900, 0)`, at fixture station 1007, so the trip outcome is `ok`) overrides. Case one: `APP_CHECK_ENFORCED=false` with `AllowAllAppCheckVerifier`. Case two: enforced with `StaticAppCheckVerifier([VALID_TOKEN])`, `appCheckToken=VALID_TOKEN`, and `appCheckEnforced=true`. Both return exit code 0 with 11 requests. If the sandbox denies the port, record the error here and rely on CI.
- `terraform test` passes in `terraform/modules/environment`, `terraform/envs/dev`, and `terraform/envs/prod` (each after `terraform init -backend=false`), and `python3 terraform/envs/tests/test_roots.py` passes.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `bash scripts/ci/check.sh` pass with no files rewritten.
- The manual local run in Concrete Steps prints eleven `PASS` lines and exits 0.
- Human acceptance: `pnpm postman dev` prints eleven `PASS` lines and exits 0, and `verify-env.sh dev` reports `PASS smoke`.

## Idempotence and Recovery

All code steps and tests can be repeated. `pnpm add` is safe to rerun; if `pnpm-lock.yaml` conflicts during a rebase, take `main`'s version and run `pnpm install`. Collection runs only read data. Rerunning `./terraform-apply.sh` is safe; to remove the grant, delete the resource and apply again. A minted token expires within an hour, and nothing writes it to disk. If `pnpm postman dev` fails with `FAIL app-check-token`, check that ADC belongs to `jacob.rubin18@gmail.com` (`gcloud auth application-default login`) and that the apply succeeded. Never grant access by hand or use a key file.

## Artifacts and Notes

Collection-level pre-request script:

```js
const token = pm.environment.get('appCheckToken');
if (token && pm.request.url.getPath().startsWith('/v1/')) {
  pm.request.headers.upsert({ key: 'X-Firebase-AppCheck', value: token });
}
```

Item pre-request script for `No App Check token`:

```js
pm.request.headers.remove('X-Firebase-AppCheck');
```

Newman call shape used by `runPostman`:

```ts
newman.run({
  collection: collectionPath,
  environment: environmentPath,
  envVar: [{ key: 'baseUrl', value: apiUrl }, { key: 'appCheckToken', value: token }],
  reporters: [],
});
```

Expected terminal output:

```text
PASS Health (200)
PASS Nearby pickup (200)
...
PASS No App Check token (401)
postman dev: 11 requests, 27 assertions, 0 failed
```

Record the exact installed `newman` and `@types/newman` versions and each red and green result here during implementation. Never paste request URLs, coordinates, search text, or tokens.

## Interfaces and Dependencies

- **Depends on:** EP-03 (API routes, `buildApp`, test helpers), EP-04 (trip and place routes, fake maps provider). Consumes EP-05's `mintAppCheckToken` and `AppCheckMintConfig`, and EP-07's `appcheck-smoke` account. The dev target needs the dev deployment from EP-08 step 5.
- **Files:** `services/api/postman/chidock-api.postman_collection.json`, `local.postman_environment.json`, `dev.postman_environment.json`, `run.ts`, `cli.ts`, `token.ts`, `README.md`; tests `services/api/test/postman/collection.test.ts`, `run.test.ts`, `collectionRun.test.ts`.
- **Exports from `run.ts`:** `PostmanTarget`, `parseTarget`, `resolveRunConfig`, `runPostman`, `writeToken`.
- **Commands:** `pnpm postman [dev]`, `pnpm --filter @chidock/api postman [local|dev]`, `pnpm --filter @chidock/api appcheck-token`.
- **Environment variables:** optional `API_URL` (overrides `baseUrl`); dev minting uses ADC.
- **Libraries:** `newman@^6`, `@types/newman@^5` (dev dependencies of `@chidock/api`).
- **Cloud resource:** `google_service_account_iam_member.appcheck_smoke_owner_token_creator` in each environment project, member `user:jacob.rubin18@gmail.com`, role `roles/iam.serviceAccountTokenCreator`, on `appcheck-smoke@chidock-<env>-ef32.iam.gserviceaccount.com`.
