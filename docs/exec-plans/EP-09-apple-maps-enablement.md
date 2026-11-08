# EP-09: Apple Maps enablement

- **Depends on:** EP-08, plus Apple Maps Server API credentials (Team ID, Key ID, `.p8` private key). **Owner confirmed both prerequisites and authorized proceeding on 2026-11-07. Dev was enabled and accepted on 2026-11-07; prod verification awaits EP-08's real-image promotion.**
- **Branch:** `codex/ep-09-apple-maps-enablement`
- **Owns:** `docs/runbooks/apple-maps.md`
- **May also edit:** `terraform/envs/dev/terraform.tfvars.example`, `terraform/envs/prod/terraform.tfvars.example`, `terraform/README.md` (link to the runbook), `services/api/src/maps/apple/**` and `services/api/test/maps/**` (only to fix response-shape differences found against the real API)
- **Owner-authorized additions:** `.gitignore`, the ignored local `secrets/` key and dev tfvars; environment-root `main.tf`, `variables.tf`, `versions.tf`, `outputs.tf`, and tests; environment-module `secret.tf`, `variables.tf`, `runtime.tf`, `versions.tf`, `outputs.tf`, and tests. These implement the owner's local-key and Terraform-upload requests on the current branch.
- **Human steps:** Yes (creating Apple credentials, applying Terraform to upload the key, live verification)

## Purpose / Big Picture

Until now, both environments have used the fake maps provider: straight-line routes and a fixed list of 15 places. This plan switches dev, then prod, to the real Apple Maps Server API, so users get real place search and real walking and cycling directions. The API code for Apple already exists and is unit-tested (EP-04). What remains is operational:

1. Create the credentials.
2. Reference the ignored local key file in environment tfvars; Terraform uploads it through a write-only argument.
3. Set the Team ID and Key ID through Terraform.
4. Flip `maps_provider` to `apple`.
5. Verify against the real service, fixing any differences between Apple's real responses and the shapes EP-04 assumed.

After this plan, `/v1/places/search?q=wrigley` returns Apple results, and `/v1/trip` returns legs whose polylines follow streets, in both environments.

## Progress

- [x] (2026-11-07 22:59Z) Owner confirmed Apple credential creation is complete; no credential values or private key were requested or read.
- [x] (2026-11-07 23:03Z) Owner confirmed EP-08 completion and explicitly authorized proceeding despite its unchanged `in progress` index status. The EP-08 row and evidence are outside this plan's scope and are unchanged.
- [x] (2026-11-07 23:03Z) Updated `main` to `f92d033`, preserving prerequisite notes, and created `codex/ep-09-apple-maps-enablement`.
- [x] (2026-11-07 23:03Z) Wrote `docs/runbooks/apple-maps.md`, added commented Apple settings to both tfvars examples, and linked the runbook from `terraform/README.md`.
- [x] (2026-11-07 23:07Z) Validated Markdown links, shell/JavaScript syntax, HCL examples, unchanged active defaults, formatting, whitespace, and seven offline verification-command scenarios. Evidence is in Artifacts and Notes.
- [x] (2026-11-07 22:59Z) (Human) Create the Maps ID and private key in the Apple Developer account (owner-reported).
- [x] (2026-11-07 23:55Z) At the owner's request, copied the downloaded key into the local ignored `secrets/` folder without displaying its contents. Folder permissions are `0700`; key permissions are `0600`; the Downloads original is preserved.
- [x] (2026-11-08 00:04Z) Implemented Terraform write-only key upload, ephemeral key input, file-path/counter inputs, and immutable API secret-version pinning at the owner's request. Added mocked root and module coverage; validation results are recorded below.
- [x] (2026-11-08 00:04Z) Pointed the ignored local dev tfvars at `../../../secrets/AuthKey_F6YBZ7HRGT.p8` with a positive upload counter, preserving all other settings; no real key contents were read. Prod inputs remain unchanged until dev acceptance.
- [x] (2026-11-08 00:09Z) Completed red-green Terraform validation: both roots initially failed for the missing managed version; all 13 Python checks, eight mocked root scenarios, and 38 module scenarios now pass. Both roots validate, recursive Terraform formatting passes in an isolated copy, and documentation checks pass.
- [x] (2026-11-08 00:26Z) Removed the manual rotation number from both roots, module inputs, examples, and ignored local tfvars. Key-file contents now drive replacement automatically through a SHA-256 fingerprint; no real key payload was read during implementation.
- [x] (2026-11-08 00:27Z) File-only upload and automatic rotation validated: 14 Python checks, 37 module scenarios, both environment validations, Terraform formatting, documentation syntax/links, and offline runbook checks pass. Unchanged-key relocation preserves both resource IDs; changed contents replace the fingerprint and secret version.
- [x] (2026-11-08 00:33Z) Removed resource counts and `count.index`, made the file path required, and added moves from the prior indexed state addresses. Both ignored local environment inputs now reference the supplied key. Four focused singleton assertions failed before implementation; 14 Python checks and all 37 module scenarios now pass, along with both root validations, formatting, and documentation checks.
- [x] (2026-11-08 00:36Z) (Human) Applied dev Terraform with `maps_provider = "fake"`, uploading the key. Read-only checks confirm dev secret version 1 is `ENABLED` and revision `chidock-api-00009-7k7` (100% traffic) pins `APPLE_MAPS_KEY_SECRET` to version 1 with `MAPS_PROVIDER=fake`. Prod has no secret versions yet and still references `latest`.
- [x] (2026-11-07) At the owner's request, set dev's ignored tfvars to `maps_provider = "apple"` with the owner-supplied Team ID and Key ID `F6YBZ7HRGT`; the key path is unchanged. `terraform fmt -check` passes. No plan or apply was run.
- [x] (2026-11-07) At the owner's request, set prod's ignored tfvars to `maps_provider = "apple"`, Key ID `F6YBZ7HRGT`, and dev's Team ID (copied without displaying it); the key path is unchanged and `terraform fmt -check` passes. No plan or apply was run. Prod's first apply will now upload secret version 1 and enable Apple together; it remains gated on dev acceptance.
- [x] (2026-11-07) (Human) Reviewed and applied the dev plan to enable Apple Maps.
- [x] (2026-11-07) Owner applied dev and prod. Read-only checks: dev `chidock-api-00011-lkz` and prod `chidock-api-00003-2vv` are Ready with 100% traffic, `MAPS_PROVIDER=apple`, Key ID `F6YBZ7HRGT`, and `APPLE_MAPS_KEY_SECRET` pinned to each project's enabled version 1.
- [x] (2026-11-07) Agent ran runbook step 3 in dev at the owner's request: `verify-env dev: all 5 checks passed` (snapshot stationCount=2079; smoke nearby, trip, places-search passed), then `PASS apple-search (public landmark with address)` and `PASS apple-trip (3 legs, ride points=159, seconds=2117, fake seconds=2351)`.
- [x] (2026-11-07) (Human) Owner reported the remaining dev acceptance checks pass: visual route geometry in Postman, the runbook step 4 log privacy check, and `terraform plan` showing `No changes.`
- [x] (2026-11-07) No response-shape differences found: dev smoke and both Apple checks parsed real Apple responses with the EP-04 schemas, so no code or test changes were needed.
- [ ] (Human) Promote real images to prod (EP-08), then repeat verification for prod. Blocked: prod still runs placeholder images.
- [ ] Record results; set status `done`.

## Surprises & Discoveries

- 2026-11-07: Prod's API and refresh job still run Google's placeholder images (`us-docker.pkg.dev/cloudrun/container/hello` and `.../job:latest`), and `gh run list --workflow promote-prod.yml` shows no runs. `verify-env prod` therefore fails snapshot, history, and health (3 of 5); its scheduler and placeholder executions pass. Prod's Apple configuration is applied but untestable until real images are promoted, so EP-08's prod rollout is not complete despite its earlier owner confirmation.
- 2026-11-07: `terraform/bootstrap` is not initialized against its GCS backend in this checkout, so `verify-env.sh` cannot read the bootstrap `region` output. Agents may not run that init. For the dev run, a temporary `/tmp` wrapper answered only that read with `us-central1` (confirmed by successful `gcloud run` describes) and passed all other calls to the real Terraform; it was deleted afterward. A person can instead run `terraform -chdir=terraform/bootstrap init` and rerun the script.
- On 2026-11-07, the owner requested implementation and confirmed Apple credential creation, resolving the original credential blocker. EP-08 remains `in progress` in both the checked-out index and fetched `origin/main`. PLANS.md rules 1 and 7 require stopping at this dependency gate; no EP-09 branch, runbook, configuration changes, or cloud operations were started. The local `main` is eight commits behind fetched `origin/main`; no pull or Git mutation was performed.
- The owner subsequently confirmed EP-08 completion and authorized preparation ahead of its index update. Implementation resumed after fast-forwarding `main`; this supersedes the initial dependency blocker above. No live EP-08 results were independently verified.
- `services/api/src/maps/apple/secret.ts` reads and caches key material only on first use, and `token.ts` caches the signing key. A malformed or revoked key can therefore fail requests after a revision becomes healthy. The runbook requires authenticated Apple requests and a new serving revision after key rotation, rather than treating health as proof.
- Existing smoke checks cover general endpoint behavior, not EP-09's street geometry, point count, or fake-duration comparison. The runbook adds a human-run public-landmark command and retains manual geometry and log inspection.
- The Google 7.x provider supports `secret_data_wo` without storing its payload in plan/state. The ephemeral module input and write-only argument require Terraform >= 1.11; local and CI Terraform are already 1.17.1. Provider debug logging must remain disabled because provider diagnostics are separate from Terraform artifact omission.
- Local provider processes could not start inside the sandbox; the isolated, backend-free mocked tests ran with approved execution escalation. That setup failure was not counted as red evidence. The root tests explicitly override local key inputs, and the scratch copy excludes every real tfvars, key, and state file.
- Mocked providers do not reproduce the Google provider SDK's force-new behavior for a counter change against existing mock state. Rotation tests therefore separately prove fresh replacement-version pinning and counter propagation against prior state. The real provider marks `secret_data_wo_version` ForceNew; actual cloud replacement and Apple authentication remain human acceptance steps.
- The subsequent file-only design supersedes that counter-specific mock limitation: built-in `terraform_data` replacement is handled by Terraform itself. Sequential mocked apply states now verify both fingerprint and secret-version resource IDs stay unchanged for identical contents at a different path and change for replacement contents. Only the fingerprint is retained in state; the payload remains write-only.

## Decision Log

- Decision: dev and prod use the same Apple key unless the owner creates separate keys; each environment stores its own copy in its own Secret Manager secret. Rationale: Apple quotas are per team, so separate keys do not add capacity, and a single key is simpler. Date: 2026-10-13.
- Decision: record owner-reported credential completion and retain `blocked` status for EP-08. Rationale: creating credentials does not satisfy the separate first-rollout dependency, and no override of that dependency has been requested. Date: 2026-11-07.
- Decision: proceed with the runbook and examples on the owner's confirmation of EP-08 completion and explicit authorization, leaving the EP-08 row unchanged. Rationale: the owner resolved the dependency question; this plan does not reconstruct or invent another plan's rollout evidence. Date: 2026-11-07.
- Decision: rotate through a matching new secret version and Terraform Key ID update, and document cached-key and `latest` transition behavior. Rationale: the Key ID change creates a revision through managed configuration; it avoids an extra label change to reconcile with Terraform. Date: 2026-11-07.
- Decision: make documentation and commented-example changes only before the human handoff. Rationale: no real Apple response mismatch has been observed. Red-green testing is not required for documentation-only changes under TESTING.md; local validation will parse the examples and exercise the documented check with simulated responses. Date: 2026-11-07.
- Decision: add `/secrets/` to `.gitignore` and copy the downloaded Apple key into that folder on the current branch. Rationale: the owner explicitly requested these paths outside EP-09's original ownership, as permitted by GIT.md. This local-storage choice overrides the runbook's general advice to keep the downloaded key outside the repository directory; the key remains ignored and untracked. No cloud upload is authorized by this local copy request. Date: 2026-11-07.

- Decision: upload key versions through Terraform using a local file path in tfvars, an ephemeral sensitive module input, and `secret_data_wo`; require Terraform >= 1.11 for the environment roots and module. Rationale: the owner requested replacing manual CLI uploads while retaining the no-secret-in-state rule. Local and CI Terraform are already 1.17.1, and the installed Google provider is 7.46.2. This authorizes edits beyond the initial EP-09 paths: environment/module variables, wiring, versions, output descriptions, runtime secret reference, tests, and a synthetic test fixture; they remain on the current branch per GIT.md. This supersedes the earlier documentation-only and manual-upload decisions. Date: 2026-11-07.
- Decision: pin the API to its managed version, use create-before-destroy and ABANDON for old versions, and require a counter increment for each payload change. Rationale: write-only data cannot be diffed, and retaining immutable prior versions keeps old revisions and rollback paired with their original Key ID. Date: 2026-11-07.

- Decision: remove the manual rotation number and upload directly from the configured file path, with automatic content-based replacement. Rationale: the owner requested eliminating the redundant input. The module reads the file directly into `secret_data_wo`, stores only its SHA-256 fingerprint in built-in `terraform_data`, and uses `replace_triggered_by` to rotate on content changes. This removes the counter and ephemeral payload input, while preserving write-only payload omission, immutable revision pinning, and retained old versions. It supersedes the prior counter-based decisions. Date: 2026-11-07.

- Decision: remove conditional resource counts and the optional-file/`latest` fallback, and require the key-file input in every environment. Rationale: the owner requested removing the unneeded count. The secret version and fingerprint tracker are now singletons; moved blocks retain state continuity from their prior `[0]` addresses. Fake-provider applies also require a local key. Existing local dev/prod tfvars are prepared with the provided ignored file path, preserving other settings. Date: 2026-11-07.
- Decision: ship without moved blocks. Rationale: no applied state ever held the indexed addresses; dev's first apply (2026-11-08 00:36Z) and prod's apply both followed the singleton change, and `terraform/` contains no `moved` declarations. This supersedes the moved-block notes in the previous decision and the 00:33Z progress entry. Date: 2026-11-07.

## Outcomes & Retrospective

Dev serves real Apple Maps search and directions. The Terraform-managed upload worked as designed: the key went into secret version 1 without entering plan or state, the API revision pins that version, and switching the provider changed only the maps settings. Real Apple responses matched the EP-04 schemas, so no adapter changes were needed. Prod has the same configuration applied, but it still runs placeholder images from before EP-08's promotion, so its Apple behavior is unverified. EP-09 stays blocked until real images reach prod and the runbook's step 3 and step 4 checks pass there.

## Context and Orientation

- **Apple Maps Server API:** see https://developer.apple.com/documentation/applemapsserverapi. It needs an Apple Developer Program membership.
- **Credentials:**
  - **Team ID:** a 10-character string, shown under Membership.
  - **Maps ID:** created under Certificates, Identifiers & Profiles → Identifiers → Maps IDs.
  - **Private key:** created under Keys, with the MapKit JS / Maps capability enabled and linked to the Maps ID. It gives a Key ID (10 characters) and a one-time download `AuthKey_<KEYID>.p8`.

  The API signs ES256 JWTs with the key and exchanges them for access tokens (implemented in `services/api/src/maps/apple/token.ts`).

- **Where configuration lives:**
  - Terraform variables `maps_provider`, `apple_maps_team_id`, and `apple_maps_key_id` in `terraform/envs/<env>/terraform.tfvars` (EP-07) become the Cloud Run variables `MAPS_PROVIDER`, `APPLE_MAPS_TEAM_ID`, and `APPLE_MAPS_KEY_ID`.
  - `apple_maps_private_key_file` is a required local path in ignored tfvars. The root resolves it relative to the environment directory and passes it to the module.
  - Each environment always manages one secret version and one fingerprint tracker, including while maps are fake. `filesha256` and a built-in `terraform_data` replacement trigger detect changed contents automatically. There is no `count`, optional-upload branch, or `latest` fallback.
  - `APPLE_MAPS_KEY_SECRET` points at the managed immutable version name, creating a dependency before the API revision is configured. `secret_data_wo` omits the key payload from plan/state; only paths and fingerprints are stored as metadata.
  - Only the `chidock-api` service account can read that secret.
- **Startup validation:** the API's config refuses `MAPS_PROVIDER=apple` unless all three Apple variables are set (EP-03). Missing configuration can prevent readiness, leaving the prior revision serving. Key loading and token exchange are lazy: a bad key can instead cause request failures after readiness, requiring explicit rollback.
- **Smoke test** (`pnpm --filter @chidock/api smoke`): already exercises search and trip.
- **Verification script:** `terraform/scripts/verify-env.sh` (EP-08).

## Plan of Work

1. **Write `docs/runbooks/apple-maps.md`:** prerequisites, how to create the Maps ID and key (with where to find Team ID and Key ID), the exact commands under Concrete Steps, how to verify, how to rotate the key (add a new secret version and apply its matching Key ID through Terraform to create a new API revision), and how to roll back (set `maps_provider = "fake"` and apply). Explain that existing instances cache keys and that revisions always pin the matching managed secret version.
2. **Implement Terraform upload and update both examples:** add a local file path to the roots and module, a content-fingerprint replacement trigger and `secret_data_wo` resource, and a pinned secret-version reference in the API configuration. Require Terraform >= 1.11 for write-only arguments. Document commented Apple settings plus the file path in the examples, and link the runbook from `terraform/README.md`. Test using only synthetic fixtures and mocked providers.
3. **After the dev switch,** compare real responses with the EP-04 assumptions:
   - search: `results[].name`, `coordinate`, `formattedAddressLines`
   - directions: `routes[0].distanceMeters`, `durationSeconds`, `stepIndexes`, `steps[].stepPathIndex`, `instructions`, `stepPaths`
   - token: `accessToken`, `expiresInSeconds`

   To capture a response safely, have the person run a one-off `curl` against Apple with a token. Save responses only for a public landmark-to-landmark route, never a personal address.

   If anything differs, update the Zod parsing and the fixtures in `services/api/src/maps/apple/**` and `services/api/test/maps/**`, run `pnpm test`, and merge. The `MapsProvider` interface must not change.

## Concrete Steps

Agent, from the repository root (the branch is already created):

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-09-apple-maps-enablement
# Write the runbook and commented examples, then validate without credentials.
pnpm exec prettier --check docs/runbooks/apple-maps.md
terraform fmt -write=false - < terraform/envs/dev/terraform.tfvars.example > /dev/null
terraform fmt -write=false - < terraform/envs/prod/terraform.tfvars.example > /dev/null
git diff --check
```

**Human steps** (dev first, then repeat with `prod` after dev passes):

```sh
MAPS_ENV=dev
MAPS_PROJECT=$(terraform -chdir="terraform/envs/$MAPS_ENV" output -raw project_id)
# Replace the existing settings in terraform/envs/$MAPS_ENV/terraform.tfvars:
#   maps_provider      = "apple"
#   apple_maps_team_id = "<TEAM ID>"
#   apple_maps_key_id  = "F6YBZ7HRGT"
#   apple_maps_private_key_file = "../../../secrets/AuthKey_F6YBZ7HRGT.p8"
terraform -chdir="terraform/envs/$MAPS_ENV" plan
terraform -chdir="terraform/envs/$MAPS_ENV" apply
terraform/scripts/verify-env.sh "$MAPS_ENV"
# Run the additional authenticated Apple check and manual inspection in the runbook:
#   /v1/places/search?q=wrigley       -> includes Wrigley Field with a street address
#   /v1/trip?from=41.8781,-87.6298&to=41.9484,-87.6553  -> 3 legs; ride polyline has many points
```

The [runbook](../runbooks/apple-maps.md) has the complete environment-specific App Check command, traffic and log checks, rotation, and rollback instructions. Expect five environment checks, two Apple-specific `PASS` summaries, manual street-geometry and privacy checks, and a final Terraform `No changes.` result for each environment. Retain the key file and a secure backup for future Terraform plan/apply operations and recovery; the key is intentionally absent from state. Never commit it.

## Validation and Acceptance

1. In dev, `verify-env.sh dev` passes with `MAPS_PROVIDER=apple`, traffic reaches the new revision, and the runbook's additional authenticated Apple check passes:
   - search returns real results with addresses
   - a Loop → Wrigley Field trip returns three legs; the ride leg's polyline has more than 10 points and its duration differs from the fake formula
   - Cloud Logging shows `maps_request` events with `provider: "apple"` and `outcome: "ok"`, and no coordinates or queries in any log line
2. `terraform plan` for dev shows "No changes." after the apply.
3. The same checks pass in prod.
4. Any response-shape fixes are merged with passing tests, and recorded in the Decision Log with before/after field names.
5. The runbook exists and covers setup, Terraform upload, rotation, and rollback.
6. Credential-free mocked tests prove both roots always manage a singleton secret version, pin the managed version, detect changed key contents automatically, reject invalid inputs, and omit the synthetic payload from plan/state JSON.

## Idempotence and Recovery

- Unchanged key contents upload no new version, even if the file path changes. A changed SHA-256 fingerprint automatically replaces the secret version and updates the API reference. Terraform creates the replacement before abandoning the prior version and retains old versions for rollback.
- If configuration prevents startup, Cloud Run can keep the previous revision serving. A bad key can instead fail requests after readiness, without automatic rollback. Set `maps_provider = "fake"` and apply to roll back, verify serving traffic and smoke, then fix and retry.
- Apple quota exhaustion shows up as `MAPS_UPSTREAM_ERROR` responses; switch back to `fake` temporarily if needed.

## Artifacts and Notes

Initial documentation preparation (2026-11-07; superseded by the Terraform implementation milestone below): runbook, README link, and commented dev/prod examples. Only documentation and comments changed; no runtime or active configuration behavior changed, so TESTING.md's documentation-only exception applies. No new dependencies were installed.

Credential-free validation:

- `pnpm exec prettier --check docs/runbooks/apple-maps.md`: passed.
- `terraform fmt -write=false - < terraform/envs/dev/terraform.tfvars.example > /dev/null` and the corresponding prod command: HCL parses. A comparison with `HEAD` confirmed both examples' active assignments are unchanged and the three Apple comments are present.
- One-off local Python validation (`/tmp/chidock-ep09-validate.py`): 25 local Markdown links resolve (including anchors); eight shell blocks and the embedded JavaScript parse; the plan retains its twelve required sections. The temporary validator is a local QA artifact, not a runtime or CI dependency.
- The same validator executed the documented JavaScript with mocked token minting and mocked fetch responses, using the real shared distance helper. Seven cases passed: valid Apple-like response, missing address, ten-point polyline, fake duration, wrong trip outcome, upstream HTTP failure, and token failure. Failure cases return nonzero and output only sanitized summaries; no credentials or network are used. This proves the documented checks' behavior, not the real Apple service.
- `git diff --check`: passed.

Terraform upload milestone (2026-11-08 00:09Z; 2026-11-07 in Chicago):

- Red: `python3 /tmp/chidock-ep09-terraformqa.py roots` ran the new root assertion against the prior implementation. The configured dev and prod scenarios both failed with `Configured Apple Maps must upload a Terraform-managed secret version`; existing checks passed.
- Green: `python3 /tmp/chidock-ep09-terraformqa.py all` passed 13 Python checks covering eight mocked dev/prod scenarios (defaults, configured apply, configured plan, missing file), plus `38 passed, 0 failed` across module scenarios. Tests cover default opt-out, immutable key references, non-retention of the synthetic payload in plan/state JSON, counter forwarding, replacement-version pinning, and missing/invalid inputs. Both roots passed `terraform validate`; recursive Terraform formatting passed in the scratch copy.
- The local QA wrapper copies only Terraform configuration, locks, tests, and a plainly synthetic fixture into a temporary directory, uses cached providers with `init -backend=false`, and never includes real tfvars, key material, or state. The temporary wrapper is not a runtime/CI dependency. Reproducible underlying checks after backend-free initialization in a clean checkout are `terraform -chdir=terraform/modules/environment test`, `python3 terraform/envs/tests/test_roots.py`, and `terraform validate` in each root.
- Final documentation check: 25 local links, eight shell blocks, one HCL block, twelve required plan sections, seven offline Apple-check cases, parsed tfvars examples with safe opt-out defaults, Prettier, and `git diff --check` all pass. No new dependencies or provider upgrades were installed.
- Dev's ignored tfvars references `../../../secrets/AuthKey_F6YBZ7HRGT.p8` and a positive counter. All other existing settings are preserved. The key remains ignored with mode `0600`, and its contents have not been inspected. No cloud plan/apply or upload was run. Review Maps settings before enabling Apple and run the human plan/apply; prod remains gated on dev acceptance.

File-only upload milestone (2026-11-08 00:27Z; supersedes the manual counter above):

- Red: `python3 /tmp/chidock-ep09-terraformqa.py roots` failed twice, for configured dev and prod, with `Setting only apple_maps_private_key_file must upload the key` after removing the counter from their test inputs. Existing checks passed.
- Green: the same isolated QA wrapper with `all` passes 14 Python checks, all eight root scenarios, `37 passed, 0 failed` for module scenarios, both root validations, and recursive Terraform formatting. Synthetic payloads are absent from plan/state JSON. Sequential apply-state checks prove an unchanged key moved to another path retains both resource IDs, while changed contents replace both and repoint the API to the replacement version.
- Removed `apple_maps_private_key_version` and `secret_data_wo_version` from active Terraform configuration, examples, and local tfvars. Only the optional file path is configured. The module validates the file, reads its content directly into the write-only field, and tracks `filesha256` using built-in `terraform_data`; there is no ephemeral payload input or extra provider dependency.
- Documentation verification still passes: 25 local links, eight shell blocks, one HCL block, twelve plan sections, seven offline runbook cases, safe file-only example defaults, Prettier, and whitespace checks. The real key was not read or uploaded, and no cloud plan/apply was run.

Human handoff: the next uncompleted action is the human dev configuration review and Terraform apply in the runbook. Secret upload, Terraform apply, live App Check minting, Apple verification, log inspection, and drift checks have not been performed by the agent. The ignored local dev key-file path was configured and its manual rotation number removed at the owner's request, without printing other tfvars values. Key contents have not been inspected. EP-09 remains blocked at this human step; prod must wait for dev acceptance. Changes remain uncommitted under the owner's session instruction requiring explicit commit approval.

Singleton-resource milestone (2026-11-08 00:33Z; supersedes optional upload):

- Red: the root test expected singleton secret-version addresses with valid synthetic key files. `python3 /tmp/chidock-ep09-terraformqa.py roots` failed all four dev/prod default/configured assertions with `Apple key upload must use a singleton secret-version resource`; existing checks passed.
- Green: `python3 /tmp/chidock-ep09-terraformqa.py all` passes 14 Python checks, eight mocked root scenarios, and all 37 module scenarios. Required missing/blank/empty key inputs are rejected, fake-provider scenarios still manage the key, immutable version pinning and automatic rotation work, and synthetic payloads remain absent from plan/state JSON. Both roots validate; recursive formatting, 25 documentation links, command syntax, seven offline runbook cases, Prettier, and whitespace checks pass.
- Removed the two resource `count` expressions, `count.index`, optional-file branches, and `latest` fallback. Added moved blocks from indexed addresses to singletons for state continuity. The key-file input is now required in each environment, even with fake maps. Local dev and prod tfvars reference the existing ignored key, preserving other settings. No real key payload, cloud state, plan, or apply was accessed during these changes.

Owner-requested local key storage (2026-11-07 23:55Z): `.gitignore` now excludes `/secrets/`; the key was copied there as an opaque file, with no contents displayed or inspected. Red: `git check-ignore --quiet --no-index -- secrets/AuthKey_F6YBZ7HRGT.p8` exited 1 before the rule. Green: the same ignore check succeeds and `git check-ignore -v` identifies `/secrets/`. `git ls-files --error-unmatch` confirms the key is untracked. `stat` confirms directory mode `0700` and key mode `0600`. The Downloads original is preserved. The later Terraform-managed workflow uses `apple_maps_private_key_file = "../../../secrets/AuthKey_F6YBZ7HRGT.p8"` from either environment root instead of a separate CLI upload.

Record live results here when supplied: switch date and revision per environment, secret version number (not contents), environment smoke output, sanitized Apple summaries, manual geometry and log-privacy results, Terraform `No changes.`, and any response-shape differences and fixes. Do not mark the plan done from local documentation validation.

Dev live results (2026-11-07): revision `chidock-api-00011-lkz` serves 100% of traffic with `MAPS_PROVIDER=apple` and secret version 1. `verify-env dev: all 5 checks passed`; `PASS apple-search (public landmark with address)`; `PASS apple-trip (3 legs, ride points=159, seconds=2117, fake seconds=2351)`. Owner-reported: street-following route geometry, clean log privacy check, and `No changes.` on the follow-up plan. No response-shape differences.

Prod live results (2026-11-07): Apple configuration and secret version 1 are applied on revision `chidock-api-00003-2vv`, but the service and refresh job still run Google's placeholder images, so `verify-env prod` fails snapshot, history, and health. Prod verification is pending EP-08's image promotion.

## Interfaces and Dependencies

- **Depends on:**
  - EP-08 (running environments, verification script)
  - EP-07 (variables and secret)
  - EP-04 (Apple provider)
  - Apple Developer Program credentials
- **Configuration:** `maps_provider`, `apple_maps_team_id`, `apple_maps_key_id`, and required `apple_maps_private_key_file` per environment; the secret `apple-maps-private-key` with one managed immutable version and one fingerprint tracker. The provider uses `secret_data_wo`, never `secret_data`; a `terraform_data` resource tracks the file fingerprint and triggers replacement automatically. Environment roots and module require Terraform >= 1.11; Google providers stay on `~> 7.0`.
- **No public API changes:** `docs/api/openapi.json` stays the same.
