# EP-21 — Maps data compliance

Active on `codex/maps-data-compliance` (owner override), based on audited b0db9cd.

## Outcome and acceptance

Keep the corresponding Apple map visible while scrolling suggestions, editing a commute or reading an outside-area result. Changing the query removes stale pins. Saved places and commutes keep their current storage and behavior.

## Scope and dependencies

[EP-04](EP-04-maps-and-trip.md), FE-03 through FE-05 are merged per the [frontend index](frontend/README.md) and present at base. Follow TD-13, 18, 19, 25 and 28. Own search, planning, saved place surfaces, results scene and additive place contract. Leave Home behavior, rental, shared MapCanvas attribution and FE-11 to their owners. Coordinate shared generated API files. No credentialed work or deployment in this handoff.

## Checkpoints

- [x] Reproduce missing markers in SearchScreen, PlanScreen, SettingsScreen and CommuteEditScreen and incorrect outside camera in ResultsScreen. Add pinned MapKit previews and frame both endpoints. The shared scene remains mounted underneath opaque modals. SaveCommuteForm shows only the rider’s name field and generic copy.
- [x] Prove Apple provider loses Place.id. Carry optional applePlaceId through PlaceSchema, `pnpm api:sync`, selection, buildCommute and savedPlaceSchema. Exercise mixed records on restart.
- [x] Owner decision on storage, recorded below. No storage migration in this plan.
- [ ] Complete the device checks under Human steps.

## Decisions and evidence

**Owner decision, 2026-12-26.** Keep storing place names, addresses and coordinates as today. Revisit only if App Review explicitly rejects the app over it. The owner accepts the open §2.5 question described here. Place IDs are saved when Apple supplies them, which would make a later migration easier. Storage does not block release.

[Attachment 6](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/) §§2.4–2.5 require corresponding maps and limited temporary storage absent written permission. [Place IDs](https://developer.apple.com/documentation/mapkit/identifying-unique-locations-with-place-ids) have an express exception. No equivalent exception found for names, addresses or coordinates from Apple, including rider-selected results. A local cap on record count does not bound retention time.

Apple’s [Place](https://developer.apple.com/documentation/applemapsserverapi/place) has an id. [AutocompleteResult](https://developer.apple.com/documentation/applemapsserverapi/autocompleteresult) supplies no such field. Located completions currently bypass detail lookup. Older records lack provenance, including whether a start came from device GPS. Home passes fully materialized endpoints straight to Results. Stripping fields today would invalidate hydration and break those trips. Do not infer origin from label text or silently send stored locations to a provider.

If the decision is reopened, ask riders to confirm each match, keep commute names, order and creation times, and seek written permission from Apple for a transition period. Places without IDs and offline use need an explicit choice first.

Focused verification from repository root:

- `cd mobile && node_modules/.bin/jest --runInBand SearchScreen PlanScreen SettingsScreen CommuteEditScreen ResultsScreen commuteRecord resultsScene` showed six screen failures before display changes (missing pins and center instead of fit). ID selection and persisted validation separately returned undefined before propagation. Final 74 passed.
- `cd services/api && ../../node_modules/.bin/vitest run test/maps/appleClient.test.ts` saw an undefined ID on a resolved completion, then 25 passed.
- `cd mobile && node_modules/.bin/jest --runInBand activeTripStorage` returned undefined IDs after a resume, then passed once the trip schema kept them. An unfinished trip is discarded on the next load after three hours, so its stored details stay until the app next opens.
- `pnpm check --changed` first exposed a stale marker helper call, now corrected. One API server test then failed while two check runs shared the machine, and passed alone. With `pnpm_config_workspace_concurrency=1` the full affected check passed, including the database integration tests. The trip storage fix came later and is covered by `pnpm check mobile`.
- The simulator check has not run.

## If App Review rejects the storage

Not scheduled. Start a new plan from these notes.

1. Ship a protected [ID lookup](https://developer.apple.com/documentation/applemapsserverapi/-v1-place-%3Aid) in the API before the client that needs it.
2. Write migrated records to new versioned keys, read them back and compare before removing anything. validatedStorage swallows write failures, so it cannot confirm a migration by itself.
3. Leave the originals intact until every record is matched or the rider has chosen what to do with it.

## Human steps

Device QA must use a matching development build (no generated iOS workspace here, no native change). On a small iPhone at default and largest text sizes, use synthetic entries to test keyboard, scrolling, nearby pins, selection, deletion, modal safe areas, native attribution links and VoiceOver on Search, Plan, Settings, Edit and outside Results. Confirm visible map coverage with the global attribution owner. No screenshots or payload logs. These checks block [release](../runbooks/ios-release.md). Follow [deployment](../agents/DEPLOYMENT.md) for later API delivery.
