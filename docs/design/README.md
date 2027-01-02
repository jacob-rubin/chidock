# ChiDock iOS design

The approved visual design for the ChiDock iOS app. The frontend ExecPlans in [../exec-plans/frontend/](../exec-plans/frontend/README.md) build these screens; when a plan and a screenshot disagree on behavior, the plan wins, and when they disagree on appearance, the screenshot wins. Three exceptions: the unreachable-server screenshot hides the Settings button, which the app now always shows so riders can reach privacy and support. The screenshots also predate the classic and e-bike split, so [Map markers](#map-styling) wins for station count pills, and they predate recent places, which replace the saved places lists in search, Plan a ride and Add commute.

## Files

- `chidock-ios-design.html`: the original design board (20 dark-mode iPhone screens at 390 × 844 points). It is a self-unpacking bundle; open it in Chrome or Safari to see every screen side by side. Fonts embedded in it are Google Fonts files under the SIL Open Font License, as its header comment states.
- `screens/*.png`: one 390 × 844 screenshot per screen, rendered from the board with headless Chrome. Plans cite these files; agents can read them directly.

The board labels every screen "dark". There is no light design, so the app ships dark only (TD-23 in [../TECHNICAL_DECISIONS.md](../TECHNICAL_DECISIONS.md)). The board's maps are illustrations; the app uses native Apple Maps in dark mode. The board has no Home station-preview screenshot; tapping a nearby station opens a glass bottom sheet with the station name and classic, e-bike, and open-dock counts, replacing the summary pill and Locate button until Close or a map tap.

## Screens

| Screenshot | Board title | Built by |
| --- | --- | --- |
| [00-first-launch.png](screens/00-first-launch.png) | 0 · First launch | FE-04 |
| [01-search.png](screens/01-search.png) | 1 · Search | FE-04 |
| [01b-search-suggestions.png](screens/01b-search-suggestions.png) | 1b · Search suggestions | FE-04 |
| [02-results.png](screens/02-results.png) | 2 · Results | FE-05 |
| [02b-commute-away-from-start.png](screens/02b-commute-away-from-start.png) | 2b · Commute opened away from its start | FE-05 |
| [03-route.png](screens/03-route.png) | 3 · Route | FE-05 |
| [04-trip-walk-to-pickup.png](screens/04-trip-walk-to-pickup.png) | 4 · Trip mode — walk to pickup | FE-06 |
| [04b-back-from-divvy.png](screens/04b-back-from-divvy.png) | 4b · Back from the Divvy app — ride starts | FE-06 |
| [04c-riding.png](screens/04c-riding.png) | 4c · Riding | FE-06 |
| [04d-at-the-dock.png](screens/04d-at-the-dock.png) | 4d · At the dock — last walk begins | FE-06 |
| [04e-last-walk.png](screens/04e-last-walk.png) | 4e · Last walk | FE-06 |
| [05-dropoff-rerouted.png](screens/05-dropoff-rerouted.png) | 5 · Trip mode — dropoff filled, rerouted | FE-06 |
| [06-arrived-save-trip.png](screens/06-arrived-save-trip.png) | 6 · Arrived — save this trip | FE-06 |
| [settings.png](screens/settings.png) | Settings | FE-03 (Add commute and Station data rows: FE-04) |
| [edge-few-bikes.png](screens/edge-few-bikes.png) | Few bikes within a 5-min walk | FE-05 |
| [edge-walk-instead.png](screens/edge-walk-instead.png) | Same station — walk instead | FE-05 |
| [edge-outside-service-area.png](screens/edge-outside-service-area.png) | Outside the service area | FE-05 |
| [edge-location-off.png](screens/edge-location-off.png) | Location off — enter a start | FE-04 |
| [edge-server-unreachable.png](screens/edge-server-unreachable.png) | Can't reach the server | FE-01 (card), FE-04 (home) |
| [edge-stale-data.png](screens/edge-stale-data.png) | Data more than 10 min old | FE-04 |

## Colors

Values are taken from the board's markup. FE-00 puts them in `mobile/lib/theme/colors.ts` under these names.

| Name | Value | Used for |
| --- | --- | --- |
| `mapBase` | `#1C1F25` | Screen background behind the map |
| `ink` | `#15171B` | Route outline, deepest background |
| `inkRaised` | `#1B1D22` | Destination marker border |
| `textPrimary` | `#F2F2F7` | Primary text |
| `textSecondary` | `#AEAEB2` | Secondary text, captions |
| `textTertiary` | `#8E8E93` | Completed steps, inactive counts, gray markers |
| `textMuted` | `#D1D1D6` | Walking route dots, banner body text |
| `white` | `#FFFFFF` | Text on filled buttons and markers |
| `accent` | `#1A73E8` | Primary buttons, pickup marker, user dot, maneuver tile |
| `accentText` | `#71A8F1` | Bike counts, overlines, ride route (the accent lifted 38% toward white, as the board computes it) |
| `dropoff` | `#C2410C` | Dropoff marker, "Dropoff changed" icon |
| `dropoffText` | `#FF9F5A` | Dock counts, DROPOFF overline |
| `dropoffRoute` | `#FF8A3D` | Dropoff ring on route maps |
| `riding` | `#1E7F45` | "Welcome back — you're riding" icon |
| `warning` | `#FBBF24` | Warning and stale icons |
| `warningMarker` | `#B45309` | Low-availability station marker |
| `danger` | `#E5484D` | Place pins in search results |
| `fillControl` | `rgba(120,120,128,0.28)` | Close buttons, step icons, secondary buttons |
| `fillCard` | `rgba(80,82,90,0.42)` | Cards inside sheets |
| `separator` | `rgba(84,84,88,0.6)` | List separators |
| `grabber` | `rgba(235,235,245,0.3)` | Native sheet grabber tint |
| `warningSurface` | `rgba(98,48,14,0.8)` | Warning banner tint |

The board's color picker also offers `#0E8C96`, `#6B5BE6`, and `#48484A` as alternative accents. They are not used.

**Glass surface.** Floating bars, pills, sheets, and banners use native Liquid Glass (TD-36), so their appearance comes from iOS and not from the screenshots. Warning banners tint the glass with `warningSurface`. Cards inside a panel use `fillCard`. Buttons, text fields, pickers, and steppers are SwiftUI controls and keep their system sizes.

## Type

The board uses the iOS system font (SF Pro); the app uses React Native's default system font. Sizes are in points.

| Style | Size / weight | Example |
| --- | --- | --- |
| `largeTitle` | 28 / 700, letter spacing −0.5 | "Settings", "Plan a ride" |
| `count` | 30 / 700, line height 1 | "8" bikes on a station card |
| `maneuver` | 26 / 700, letter spacing −0.5 | "60 m" in the trip banner |
| `sheetTitle` | 24 / 700, letter spacing −0.4 | "Work", "You've arrived" |
| `headline` | 17 / 600 | Station names, button labels, "Home → Work" chip (15 / 600) |
| `body` | 16 / 400 | Search field, step text |
| `bodySmall` | 15 / 400 | Sheet subtitles, banner text |
| `secondary` | 14 / 400, `textSecondary` | "3 min walk · 210 m" |
| `caption` | 13 / 400, `textSecondary` | "5 classic · 3 e-bike · updated 40 s ago" |
| `overline` | 12 / 700, letter spacing 0.6, uppercase | "PICKUP", "LEG 1 OF 3 · WALK TO PICKUP" |

## Layout

- Top controls start 58 points from the top of the 844-point frame (status bar plus 4), with 16-point side margins and 10-point gaps.
- Search bar: 54 high, radius 27. Results and route top bar: 50 high, radius 25, with a 50-point round back button. Round icon buttons beside the search bar: 54.
- Commute chips: 40 high, radius 20, 15 / 600 text, white pin on a 24-point `fillControl` circle. Saved commute rows use the same pin on a 30-point circle.
- Bottom panels: inset 8 from the sides and bottom, radius 42, padding 10 / 14 / 16, 10-point gaps. Cards inside panels: `fillCard`, radius 24, padding 12 / 14.
- Primary button: 54 high, radius 27, `accent` fill, white 17 / 600 label, optional 18-point leading icon. Secondary button: same size on `fillControl`. Text button: `accentText` 16 / 600.
- Close button: 32-point circle on `fillControl`. Station icon in a card: 42-point circle.
- Trip maneuver banner: glass, 50-point `accent` tile with radius 16 holding the maneuver arrow, distance in `maneuver` style, instruction in 16 / 600.
- Notice banners ("Dropoff changed", "Welcome back"): glass, radius 24, 36-point round icon, title 16 / 700, body 14, and a small pill button ("OK", "Got it").

## Map styling

| Element | Style |
| --- | --- |
| User location | Native iOS location puck (the board draws a 22-point `accent` dot with a 3.5-point white border) |
| Pickup station | 44-point `accent` circle, 3-point white border, white bike icon; the nearby-station pill in `accentText` beside it |
| Dropoff station | 44-point `dropoff` circle, 3-point white border, white dock icon; glass count pill "6 docks" in `dropoffText`. The two pills face each other, or open outward when the dropoff is mostly east of the pickup |
| Commute start | White pin on a 32-point `accent` circle with a 3-point white border |
| Destination | Dark pin on a 32-point `textPrimary` circle with a 3-point `inkRaised` border |
| Nearby station (home map) | Glass pill with a bike icon for classic bikes and a bolt icon for e-bikes, each with its count, in `accentText`, omitting any zero type when bikes are available; `textTertiary` when below the minimum or when data is stale; `warningMarker` fill for a low-availability pickup; an empty station (0 bikes) is a hollow pill with a 1.5-point dashed gray outline and a bike icon with `textTertiary` "0", even when data is stale. Tapping a pill opens the Home station preview sheet |
| Ride leg | `ink` line 12 wide under an `accentText` line 7 wide, round caps and joins |
| Walking legs | `textMuted` dots: line 5 wide, dash pattern 0 / 9, round caps |
| Route stop rings | 10-point circles: pickup ring `accentText` on `#2C2C2E`, dropoff ring `dropoffRoute` |
| Trip mode | Completed legs `textTertiary` at 55–60% opacity; upcoming legs at 40% opacity; current leg full color |
| Leg time pills | Glass pill on each leg ("3 min", bike icon + "9 min", "2 min") |

## Icons

SwiftUI controls use SF Symbols from [symbols.ts](../../mobile/src/components/ui/symbols.ts). Only icons rendered by [Icon](../../mobile/src/components/ui/Icon.tsx) need SVG paths.

The SVG icons are 24 × 24 line drawings with no fill, `currentColor` stroke 2.2–2.6 wide, round caps and joins, except **locate** and **bolt**, which are filled. The app draws them with `react-native-svg` from these paths.

| Name | SVG elements |
| --- | --- |
| `bike` | `circle(6,16,r3.5)`, `circle(18,16,r3.5)`, `M6 16l4-7h5l3 7M10 9l3 7H6M14 6h3` |
| `bolt` (filled) | `M13 2L4.5 13.5h6L9.5 22 19.5 10.5h-6L13 2z` |
| `dock` | `M5 20V9a7 7 0 0 1 14 0v11M9 20v-7M15 20v-7` |
| `walk` | `circle(13,4.5,r1.8)`, `M10 21l2-6 3 3v3M12 15l1-6-3 1-2 3M13 9l2 3h3` |
| `search` | `circle(11,11,r7)`, `M20 20l-4-4` |
| `sliders` | `M4 7h10M18 7h2M4 17h4M12 17h8`, `circle(16,7,r2)`, `circle(10,17,r2)` |
| `plus` | `M12 5v14M5 12h14` |
| `clock` | `circle(12,12,r8)`, `M12 8v4l3 2` |
| `locate` (filled) | `M20.5 3.5L3.5 10.6l7.3 2.1 2.1 7.3z` |
| `locationOff` | locate path, `M3 3l18 18` |
| `back` | `M15 5l-7 7 7 7` |
| `chevron` | `M9 5l7 7-7 7` |
| `arrowRight` | `M5 12h14M13 6l6 6-6 6` |
| `arrowDown` | `M12 5v14M6 13l6 6 6-6` |
| `close` | `M6 6l12 12M18 6L6 18` |
| `star` | `M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z` |
| `turnRight` | `M7 20v-7a4 4 0 0 1 4-4h8M15 5l4 4-4 4` |
| `turnLeft` | `M17 20v-7a4 4 0 0 0-4-4H5M9 5L5 9l4 4` |
| `straight` | `M12 20V5M6 11l6-6 6 6` |
| `checkCircle` | `circle(12,12,r9)`, `M8 12l3 3 5-6` |
| `check` | `M5 12.5l4.5 4.5L19 7.5` |
| `pin` | `M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z`, `circle(12,10,r2)` |
| `pinOff` | pin outline path, `M4 4l16 16` |
| `unlock` | `rect(5,11,14,9,rx2)`, `M8 11V8a4 4 0 0 1 7.5-2` |
| `refresh` | `M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5` |
| `warning` | `M12 4l9 16H3z`, `M12 10v4M12 17v.5` |
| `cloudOff` | `M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z`, `M4 4l16 16` |

The app icon in the first-launch screen is a white bike icon on a rounded `accent` square; FE-07 turns it into the App Store icon.

