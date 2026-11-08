# Apple Maps setup, verification, and recovery

This runbook switches ChiDock from the fake maps provider to Apple Maps Server API, first in dev and then in prod. The API implementation already exists; no public API change is required. The execution record lives in [EP-09](../exec-plans/EP-09-apple-maps-enablement.md).

## Prerequisites

- EP-08's dev and prod rollout is complete: real images, enabled refresh schedules, fresh station snapshots, and authenticated smoke checks.
- An Apple Developer Program membership, a Maps ID, Team ID, Key ID, and the original downloaded `.p8` private key.
- Node.js and pnpm, Terraform >= 1.11, the Google Cloud CLI, and installed workspace dependencies (`pnpm install --frozen-lockfile`).
- Both environment Terraform roots and bootstrap are initialized, following [Terraform setup](../../terraform/README.md). Initialization against the cloud backend is a human step.
- Your Google account can create secret versions through Terraform and apply the environment configuration. Your application-default credentials (ADC, the credentials local libraries use) can impersonate each environment's `appcheck-smoke` signer. See [Verify](../../terraform/README.md#verify) for read permissions and the Terraform-managed signer grant.

Dev and prod use the same Apple key unless the owner chooses separate keys. Each environment has its own `apple-maps-private-key` secret. Keep the private key in the ignored root `secrets/` folder or another secure local path, with owner-only file permissions. Retain a secure backup. Put only its path in ignored tfvars. The module reads key contents directly into a write-only provider argument; Terraform stores a SHA-256 fingerprint to detect file changes, not the key contents. Never share keys or authentication tokens in rollout evidence. Do not enable shell tracing (`set -x`).

## Human steps: create Apple credentials

Skip this section when the credentials already exist.

1. Sign in to the [Apple Developer account](https://developer.apple.com/account/). Find the 10-character Team ID under **Membership details**, following [Apple's Team ID instructions](https://developer.apple.com/help/glossary/team-id/).
2. Open **Certificates, Identifiers & Profiles → Identifiers → +**, select **Maps IDs**, and register a description and reverse-domain identifier, such as `maps.com.chidock`.
3. Under **Keys → +**, create a key with **MapKit JS** enabled, configure it to use the Maps ID, and register it. Record its Key ID and download the `.p8` file; the download is available only once.

Follow [Apple's Maps identifier and private key guide](https://developer.apple.com/help/account/capabilities/create-a-maps-identifier-and-private-key/) for the account workflow. A Maps ID is associated with the Apple key; it is not a ChiDock Terraform input. The API signs its own developer token and exchanges it for an access token; you do not need to create a static Maps token.

## Human steps: enable dev

Run commands from the repository root. Stop on any error before proceeding to the next block. These commands use your credentials; coding agents must not upload secrets, apply Terraform, mint tokens, or run live verification.

### 1. Configure the local key file

Use the Google login and ADC established in EP-08. If they have expired, run `gcloud auth login` and `gcloud auth application-default login` yourself first. Terraform uploads the key; no separate `gcloud secrets` command is needed.

```sh
MAPS_ENV=dev
MAPS_PROJECT=$(terraform -chdir="terraform/envs/$MAPS_ENV" output -raw project_id)
```

Edit the existing ignored `terraform/envs/dev/terraform.tfvars`. Replace existing settings rather than appending duplicate assignments. Preserve all other configuration, including the enabled refresh schedule.

```hcl
maps_provider                  = "apple"
apple_maps_team_id             = "YOURTEAMID"
apple_maps_key_id              = "YOURKEYID"
apple_maps_private_key_file    = "../../../secrets/AuthKey_YOURKEYID.p8"
```

Replace Team ID, Key ID, and the filename with your values. The path is relative to `terraform/envs/dev` (and has the same form in prod), not the terminal's initial directory; absolute paths and `~/` paths also work. For the owner's current key, use `../../../secrets/AuthKey_F6YBZ7HRGT.p8` and Key ID `F6YBZ7HRGT`. HCL variable files contain literal values: do not put `file(...)` or the key contents in tfvars. Terraform reads the file for you.

The key-file path is required for each environment, including while `maps_provider = "fake"`. Terraform always manages one secret version and one fingerprint tracker. The file must exist and be nonempty. Content changes trigger replacement automatically; moving an unchanged key to another path does not upload a new version.

### 2. Review and apply

```sh
terraform -chdir="terraform/envs/$MAPS_ENV" plan
terraform -chdir="terraform/envs/$MAPS_ENV" apply
```

Review the plan before approving it. Expect a singleton `google_secret_manager_secret_version` to be created and the API's maps configuration to change, creating a new Cloud Run revision. The root passes the resolved file path to the module, which reads the key only for validation and the provider's `secret_data_wo` field. The payload is omitted from plan/state; the path and fingerprint are ordinary metadata. This requires [Terraform's write-only support](https://developer.hashicorp.com/terraform/language/manage-sensitive-data/write-only), available from 1.11, and the existing Google 7.x provider.

The API's `APPLE_MAPS_KEY_SECRET` points to the managed version's full resource name, rather than `latest`. Terraform creates the version before configuring that revision. Rotation creates the replacement before relinquishing management of the prior version, and `deletion_policy = "ABANDON"` retains old versions for existing revisions and rollback. The API image stays at its deployed digest because Terraform ignores image changes. Investigate unrelated changes before applying.

Keep the key file available and unchanged between plan and apply, and available for future Terraform operations; it is intentionally absent from state. Leave `TF_LOG` and provider debug logging disabled, and do not enable shell tracing. If using a saved plan, the local file is still required at apply time.

Missing Apple configuration fails startup validation. A malformed or revoked private key can fail only on the first Apple request: Secret Manager access and token exchange are lazy. A passing health check or ready revision does not prove Apple works, and a request failure does not automatically roll back traffic.

### 3. Verify the environment and Apple behavior

```sh
terraform/scripts/verify-env.sh "$MAPS_ENV"
gcloud run services describe chidock-api \
  --region=us-central1 --project="$MAPS_PROJECT" \
  --format='yaml(status.latestReadyRevisionName,status.traffic)'
```

Expect all five environment checks to pass and traffic to reach the new Apple-configured revision. If traffic was pinned to an old revision during an earlier rollback, follow [Terraform's Rollback instructions](../../terraform/README.md#rollback) before accepting the switch. Do not count smoke results from the old fake revision as Apple verification.

Run this additional public-landmark check in the same terminal. It reads environment-specific Firebase configuration from Terraform, mints a Firebase App Check token (the attestation required by `/v1`), and sends that token only in request headers. It prints no tokens, queries, coordinates, full URLs, or raw response bodies.

```sh
export MAPS_API_URL=$(terraform -chdir="terraform/envs/$MAPS_ENV" output -raw api_url)
export MAPS_PROJECT
export MAPS_APP_ID=$(terraform -chdir="terraform/envs/$MAPS_ENV" output -raw firebase_ios_app_id)
export MAPS_SIGNER=$(terraform -chdir="terraform/envs/$MAPS_ENV" output -raw appcheck_smoke_service_account)
pnpm --silent --filter @chidock/api exec node \
  --conditions=@chidock/source --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { haversineMeters } from '@chidock/shared';
import { mintAppCheckToken } from './scripts/smoke/appCheck.ts';

let check = 'app-check-token';
try {
  const token = await mintAppCheckToken({
    appId: process.env.MAPS_APP_ID,
    projectId: process.env.MAPS_PROJECT,
    serviceAccount: process.env.MAPS_SIGNER,
  });
  const get = async (path, params) => {
    const url = new URL(path, process.env.MAPS_API_URL);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, {
      headers: { 'X-Firebase-AppCheck': token },
      signal: AbortSignal.timeout(30_000),
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  check = 'apple-search';
  const search = await get('/v1/places/search', { q: 'wrigley' });
  assert(search.places.some((place) =>
    /wrigley field/i.test(place.name) &&
    typeof place.address === 'string' && place.address.trim().length > 0));
  console.log('PASS apple-search (public landmark with address)');

  check = 'apple-trip';
  const trip = await get('/v1/trip', {
    from: '41.8781,-87.6298',
    to: '41.9484,-87.6553',
  });
  assert.equal(trip.outcome, 'ok');
  assert.deepEqual(trip.legs.map((leg) => leg.kind), ['walk', 'ride', 'walk']);
  const ride = trip.legs[1];
  assert(ride.polyline.length > 10);
  const fakeDistance = Math.round(haversineMeters(ride.from, ride.to) * 1.3);
  const fakeSeconds = Math.round(fakeDistance / 4.5);
  assert.notEqual(ride.durationSeconds, fakeSeconds);
  console.log(`PASS apple-trip (3 legs, ride points=${ride.polyline.length}, seconds=${ride.durationSeconds}, fake seconds=${fakeSeconds})`);
} catch {
  console.error(`FAIL ${check}`);
  process.exitCode = 1;
}
JS
```

Expect `PASS apple-search` and `PASS apple-trip`. The fake comparison uses the current fake provider's 1.3 straight-line distance factor and cycling speed of 4.5 meters/second for the actual selected stations. If live bike availability prevents an `ok` trip, investigate or retry when stations are available; do not weaken the acceptance check. If Apple and fake durations coincide, inspect the route and record the result before accepting it.

For manual inspection, use the [Postman collection](../../services/api/postman/README.md) with the selected environment's API URL and App Check token. Dev's `pnpm appcheck-token` copies a dev token to the clipboard; it must not be used for prod. Inspect `/v1/places/search?q=wrigley` for Wrigley Field and a street address, and `/v1/trip?from=41.8781,-87.6298&to=41.9484,-87.6553` for walking and cycling instructions and a polyline that follows streets. The command above counts points; visual inspection must confirm the route geometry. Any saved response must use only these public landmarks, with authentication headers removed.

### 4. Check application logs and Terraform drift

In Google Cloud Logs Explorer for the selected project, filter:

```text
resource.type="cloud_run_revision"
resource.labels.service_name="chidock-api"
jsonPayload.event="maps_request"
jsonPayload.provider="apple"
```

Use a time range covering the requests you just made. Confirm `search` and `directions` events with `outcome: "ok"` from the new revision. Maps events contain only the event, provider, operation, outcome, latency, and standard logger metadata. Inspect application request logs as well: they must use route patterns and contain no coordinates, search queries, destinations, full request URLs, or tokens. EP-07 excludes Cloud Run platform request logs for this API because their URLs can contain query parameters. Share only sanitized event summaries.

```sh
terraform -chdir="terraform/envs/$MAPS_ENV" plan
```

Expect `No changes.` Record the date, revision, environment verification output, Apple check summaries, manual geometry result, log privacy result, and drift result in EP-09.

## Human steps: enable prod

Proceed only after every dev check passes and any provider fixes have been merged, deployed, and reverified in dev.

Set `MAPS_ENV=prod` and repeat the four numbered sections above, omitting the `MAPS_ENV=dev` assignment. Recompute `MAPS_PROJECT` for prod before applying. Edit `terraform/envs/prod/terraform.tfvars` instead of dev's file. Set the file path in prod as well, even if both environments use the same local key. Its Terraform apply uploads a separate version into prod's secret. Re-export every verification variable from prod's Terraform outputs so the App Check token belongs to prod.

Expect `verify-env prod: all 5 checks passed`, both Apple `PASS` summaries, successful manual inspection and log checks, and `No changes.` Record prod's results separately. Retain the local key and a secure backup; the file remains necessary for future Terraform operations.

## Response differences and troubleshooting

The Apple adapter parses search fields `results[].name`, `coordinate`, and `formattedAddressLines`; directions fields `routes[].distanceMeters`, `durationSeconds`, `stepIndexes`, `steps[].stepPathIndex`, `instructions`, and `stepPaths`; and token fields `accessToken` and `expiresInSeconds`.

| Symptom                                  | Next action                                                                                                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New revision will not start              | Check the configured provider and Apple variable presence. Preserve the last good revision while fixing configuration.                                                     |
| `FAIL app-check-token`                   | Check ADC and the environment's Terraform-managed signer grant. Do not disable App Check or grant IAM manually.                                                            |
| `FAIL apple-search` or `FAIL apple-trip` | Check HTTP status in the manual client and sanitized `maps_request` outcomes. A healthy API can still have a bad key, failed token exchange, or response parsing mismatch. |
| `MAPS_UPSTREAM_ERROR`                    | Check Apple key status, Team/Key ID pairing, upstream availability, and quota. Roll back to fake if necessary.                                                             |
| Smoke passes but no Apple events         | Confirm traffic reaches the Apple-configured revision. Fake-provider success is insufficient.                                                                              |
| Stale snapshot or unavailable stations   | Resolve refresh or availability issues before accepting the cycling trip; the Maps switch does not refresh station data.                                                   |

If needed, a person may capture an Apple response for a public landmark request using Apple's [Server API documentation](https://developer.apple.com/documentation/applemapsserverapi) and [token instructions](https://developer.apple.com/documentation/applemapsserverapi/creating-and-using-tokens-with-maps-server-api). Do not paste tokens or raw credential errors into the repo or chat. Before changing parsing, reproduce the difference in a sanitized fixture and prove a focused test fails. Fix only the provider schemas/mapping and maps tests, preserve `MapsProvider` and the public API, then run `pnpm lint`, `pnpm typecheck`, and `pnpm test`. Record the before/after fields in EP-09 and reverify the deployed fix before prod.

## Human steps: rotate a key

1. Create a replacement Apple key and retain the old key while transitioning. Apple allows two keys per Maps ID; see the [key guide](https://developer.apple.com/help/account/capabilities/create-a-maps-identifier-and-private-key/).
2. Save the replacement `.p8` in the ignored `secrets/` folder with owner-only permissions. In dev tfvars, update `apple_maps_private_key_file` and `apple_maps_key_id` to match. Change the Team ID too if the team changed.
3. Review and apply dev. Terraform creates the new secret version and changes the API revision's pinned secret reference. Existing revisions continue reading their prior version. Repeat all dev verification, then repeat the tfvars changes, apply, and verification for prod.
4. Revoke the old Apple key only after both environments and their serving revisions use the replacement key. Keep prior secret versions available until rollback is no longer needed; Terraform intentionally abandons rather than destroys them on replacement.

Changing the file contents changes its [SHA-256 fingerprint](https://developer.hashicorp.com/terraform/language/functions/filesha256). A built-in [terraform_data replacement trigger](https://developer.hashicorp.com/terraform/language/resources/terraform-data) then replaces the secret version and updates the API's pinned reference automatically. No additional provider, provisioner, timestamp, or manual rotation number is needed. Existing revisions retain their prior pinned version. The API always references the managed immutable version; there is no optional-upload or `latest` fallback branch.

## Human steps: rollback

For the affected environment, replace `maps_provider` with `"fake"` in its ignored `terraform.tfvars`. Preserve the managed key path so rollback does not alter secret-version management, then run:

```sh
terraform -chdir="terraform/envs/$MAPS_ENV" plan
terraform -chdir="terraform/envs/$MAPS_ENV" apply
terraform/scripts/verify-env.sh "$MAPS_ENV"
terraform -chdir="terraform/envs/$MAPS_ENV" plan
```

Expect authenticated smoke to pass and Terraform to report `No changes.` Confirm serving traffic and `maps_request` events with `provider: "fake"`. Apple-specific acceptance checks will fail intentionally while fake is selected. Record the rollback time and reason; do not mark EP-09 done. Restore a matching Apple key and Key ID, set the provider back to `apple`, apply, and repeat verification when ready. If traffic is pinned or the new revision fails readiness, use the existing [Cloud Run rollback procedure](../../terraform/README.md#rollback).

Reapplying unchanged configuration does not upload another version. To restore a known good key, select its secure local backup, restore its matching Key ID, and apply. Terraform detects the changed contents and uploads a new version automatically. Existing good Cloud Run revisions can also be used via the linked traffic rollback procedure because their secret versions are retained. Record retained versions for later human-managed cleanup.
