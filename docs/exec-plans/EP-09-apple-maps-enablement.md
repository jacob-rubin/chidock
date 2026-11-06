# EP-09: Apple Maps enablement

- **Depends on:** EP-08, plus Apple Maps Server API credentials (Team ID, Key ID, `.p8` private key). **Blocked until the credentials exist.**
- **Branch:** `codex/ep-09-apple-maps-enablement`
- **Owns:** `docs/runbooks/apple-maps.md`
- **May also edit:** `terraform/envs/dev/terraform.tfvars.example`, `terraform/envs/prod/terraform.tfvars.example`, `terraform/README.md` (link to the runbook), `services/api/src/maps/apple/**` and `services/api/test/maps/**` (only to fix response-shape differences found against the real API)
- **Human steps:** Yes (creating Apple credentials, storing the key, applying Terraform)

## Purpose / Big Picture

Until now, both environments have used the fake maps provider: straight-line routes and a fixed list of 15 places. This plan switches dev, then prod, to the real Apple Maps Server API, so users get real place search and real walking and cycling directions. The API code for Apple already exists and is unit-tested (EP-04). What remains is operational:

1. Create the credentials.
2. Store the private key in Secret Manager.
3. Set the Team ID and Key ID through Terraform.
4. Flip `maps_provider` to `apple`.
5. Verify against the real service, fixing any differences between Apple's real responses and the shapes EP-04 assumed.

After this plan, `/v1/places/search?q=wrigley` returns Apple results, and `/v1/trip` returns legs whose polylines follow streets, in both environments.

## Progress

- [ ] Confirm EP-08 is `done` and Apple credentials exist; otherwise leave the status `blocked`.
- [ ] Write `docs/runbooks/apple-maps.md`; update the tfvars examples and the README link.
- [ ] (Human) Create the Maps ID and private key in the Apple Developer account.
- [ ] (Human) Add the key to `apple-maps-private-key` in dev; set the variables; apply dev.
- [ ] (Human) Verify in dev (smoke test plus manual search and cycling trip).
- [ ] Fix any response-shape differences (code and tests) if found.
- [ ] (Human) Repeat for prod.
- [ ] Record results; set status `done`.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: dev and prod use the same Apple key unless the owner creates separate keys; each environment stores its own copy in its own Secret Manager secret. Rationale: Apple quotas are per team, so separate keys do not add capacity, and a single key is simpler. Date: 2026-10-13.

## Outcomes & Retrospective

Not started.

## Context and Orientation

- **Apple Maps Server API:** see https://developer.apple.com/documentation/applemapsserverapi. It needs an Apple Developer Program membership.
- **Credentials:**
  - **Team ID:** a 10-character string, shown under Membership.
  - **Maps ID:** created under Certificates, Identifiers & Profiles → Identifiers → Maps IDs.
  - **Private key:** created under Keys, with the MapKit JS / Maps capability enabled and linked to the Maps ID. It gives a Key ID (10 characters) and a one-time download `AuthKey_<KEYID>.p8`.

  The API signs ES256 JWTs with the key and exchanges them for access tokens (implemented in `services/api/src/maps/apple/token.ts`).
- **Where configuration lives:**
  - Terraform variables `maps_provider`, `apple_maps_team_id`, and `apple_maps_key_id` in `terraform/envs/<env>/terraform.tfvars` (EP-07) become the Cloud Run variables `MAPS_PROVIDER`, `APPLE_MAPS_TEAM_ID`, and `APPLE_MAPS_KEY_ID`.
  - `APPLE_MAPS_KEY_SECRET` already points at `projects/<env project>/secrets/apple-maps-private-key/versions/latest`.
  - Only the `chidock-api` service account can read that secret.
- **Startup validation:** the API's config refuses `MAPS_PROVIDER=apple` unless all three Apple variables are set (EP-03), so a wrong apply fails fast. The new revision will not become ready, and the previous one keeps serving.
- **Smoke test** (`pnpm --filter @chidock/api smoke`): already exercises search and trip.
- **Verification script:** `terraform/scripts/verify-env.sh` (EP-08).

## Plan of Work

1. **Write `docs/runbooks/apple-maps.md`:** prerequisites, how to create the Maps ID and key (with where to find Team ID and Key ID), the exact commands under Concrete Steps, how to verify, how to rotate the key (add a new secret version, then restart the API with `gcloud run services update chidock-api --update-labels=key-rotated=<date>`, or deploy any revision), and how to roll back (set `maps_provider = "fake"` and apply).
2. **Update both `terraform.tfvars.example` files** with commented `maps_provider = "apple"`, `apple_maps_team_id = "ABCDE12345"`, `apple_maps_key_id = "XYZ9876543"`. Link the runbook from `terraform/README.md`.
3. **After the dev switch,** compare real responses with the EP-04 assumptions:
   - search: `results[].name`, `coordinate`, `formattedAddressLines`
   - directions: `routes[0].distanceMeters`, `durationSeconds`, `stepIndexes`, `steps[].stepPathIndex`, `instructions`, `stepPaths`
   - token: `accessToken`, `expiresInSeconds`

   To capture a response safely, have the person run a one-off `curl` against Apple with a token. Save responses only for a public landmark-to-landmark route, never a personal address.

   If anything differs, update the Zod parsing and the fixtures in `services/api/src/maps/apple/**` and `services/api/test/maps/**`, run `pnpm test`, and merge. The `MapsProvider` interface must not change.

## Concrete Steps

Agent:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-09-apple-maps-enablement
# write the runbook and example changes; open a pull request
```

**Human steps** (dev first, then repeat with `prod`):

```sh
ENV=dev
PROJECT=$(terraform -chdir=terraform/envs/$ENV output -raw project_id)
gcloud secrets versions add apple-maps-private-key --data-file=AuthKey_<KEYID>.p8 --project="$PROJECT"
# terraform/envs/$ENV/terraform.tfvars:
#   maps_provider      = "apple"
#   apple_maps_team_id = "<TEAM ID>"
#   apple_maps_key_id  = "<KEY ID>"
terraform -chdir=terraform/envs/$ENV apply
terraform/scripts/verify-env.sh $ENV
# Manual checks with a minted App Check token (see terraform/README.md "Verify"):
#   /v1/places/search?q=wrigley       -> includes Wrigley Field with a street address
#   /v1/trip?from=41.8781,-87.6298&to=41.9484,-87.6553  -> 3 legs; ride polyline has many points
```

Delete the local `.p8` file after storing it, or keep it in a password manager. Never commit it.

## Validation and Acceptance

1. In dev, `verify-env.sh dev` passes with `MAPS_PROVIDER=apple`:
   - search returns real results with addresses
   - a Loop → Wrigley Field trip returns three legs; the ride leg's polyline has more than 10 points and its duration differs from the fake formula
   - Cloud Logging shows `maps_request` events with `provider: "apple"` and `outcome: "ok"`, and no coordinates or queries in any log line
2. `terraform plan` for dev shows "No changes." after the apply.
3. The same checks pass in prod.
4. Any response-shape fixes are merged with passing tests, and recorded in the Decision Log with before/after field names.
5. The runbook exists and covers setup, rotation, and rollback.

## Idempotence and Recovery

- Adding a secret version is safe; `latest` always points at the newest.
- If the API fails to start after the switch (bad key or missing variable), Cloud Run keeps the previous revision serving. Set `maps_provider = "fake"` and apply to roll back, then fix and retry.
- Apple quota exhaustion shows up as `MAPS_UPSTREAM_ERROR` responses; switch back to `fake` temporarily if needed.

## Artifacts and Notes

Record here:
- the date of the switch per environment
- smoke output
- example (non-personal) search and trip summaries
- any shape differences found

## Interfaces and Dependencies

- **Depends on:**
  - EP-08 (running environments, verification script)
  - EP-07 (variables and secret)
  - EP-04 (Apple provider)
  - Apple Developer Program credentials
- **Configuration:** `maps_provider`, `apple_maps_team_id`, and `apple_maps_key_id` per environment; the secret `apple-maps-private-key` (version `latest`).
- **No public API changes:** `docs/api/openapi.json` stays the same.
