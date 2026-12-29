# FE-11 — Explore Chicago

Branch `codex/fe-11-explore-chicago` · Implementation **active** · Base `b0db9cd`

## Outcome and acceptance

A visitor or App Review tester outside Chicago sees a working app. When GPS is more than 50 km from the Loop, Home shows the Loop with live station counts and a notice that says "You're outside Chicago". **Where to?** asks for both a start and a destination. The visitor can preview a route between two Chicago places. A rider in Chicago sees no change.

## Scope and dependencies

- `utils/geo/isOutsideChicago.ts` holds the distance rule. `useChicagoLocation` in `stores/locationStore.ts` returns no position outside Chicago. Home, Search, Plan a ride, Results and the Settings station row share that rule.
- Results opens Plan a ride for another search when the rider is outside Chicago or the start had no stations. Saved commutes keep their saved start without offering a distant GPS start.
- No API, storage, permission, native or trip changes. The Apple Maps search, storage and attribution work keeps its interfaces.

## Checkpoints

- [x] Add failing tests for the distance rule, Home, Search, Plan a ride and Results, then make them pass.
- [x] Check the notice in the simulator on a small iPhone at default and largest text sizes, and run `pnpm e2e:ios`.

## Decisions and evidence

- The owner replaced the first design, which added an Explore mode and extra buttons, with this smaller one on 2026-12-26.
- Someone within 50 km but far from any station gets no notice. A trip from there still reaches "No stations near your start", and its search button now asks for another start.
- The map still shows the system location dot at the visitor's real position.
- Home keeps the previous station markers during a location change and hides the summary until the new counts arrive.
- The focused Results and Home tests first failed on the distant GPS start and the premature station summary. Both passed after the fixes. `pnpm check --changed` passed all 626 mobile tests, and `pnpm e2e:ios --headless` passed all four flows.
- On an iPhone SE (3rd generation) simulator, the notice fit at default and largest text sizes. A temporary Maestro flow confirmed that **Where to?** opened the planner with both fields. Both stub stations were outside the initial view. Home tests verified the Loop request and station markers.

## Human steps

Apple's [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) ask for full access, live services and explanatory notes under Before You Submit, and for a manual alternative to location under 5.1.1(iv).

- [ ] Before submission, the project owner follows the [iOS release runbook](../../runbooks/ios-release.md) and checks a TestFlight build on an iPhone with a location outside Chicago and one inside, with location allowed and declined.

### Proposed App Review notes after verification

> ChiDock covers Chicago's Divvy bikes. No sign-in is needed. Outside Chicago, the map shows live bike counts in the Loop. Tap Where to? and choose two Chicago places in From and To, then tap See route. If the app suggests walking, try places farther apart. Start trip follows a ride in person.
