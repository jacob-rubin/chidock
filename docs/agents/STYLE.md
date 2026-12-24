# Code style

Read this before writing code. Formatting and lint rules are enforced by `pnpm lint` (ESLint and Prettier); the rules below are not.

## Readable code and pure functions

Put readability first. Choose clear names and straightforward steps over short or clever code, and give each function one job.

Put meaningful rules and calculations in pure functions, which use only their arguments and return a result without changing anything else. Pass in the current time, position and settings. Let screens, hooks and services read state, call the function and act on the result.

- Extract a rule when it has branches worth testing or more than one caller.
- Keep simple one-line choices inline. Another function would only give the reader one more place to look.
- Keep behavior the same when you extract a rule from existing code, and leave unrelated code alone.

```ts
// Do: a pure function holds the rule
function rideRequest(
  origin: JourneyEndpoint | null,
  destination: JourneyEndpoint | null,
): JourneyRequest | null {
  if (!origin || !destination) return null;
  return { origin: { kind: OriginKind.Place, ...origin }, destination, commuteId: null };
}

// and the screen acts on the result
const request = rideRequest(origin, destination);
if (request) {
  useJourney.getState().setRequest(request);
  router.dismissTo('/results');
}

// Don't: build the request inside the code that saves it and navigates
if (origin && destination) {
  useJourney.getState().setRequest({
    origin: { kind: OriginKind.Place, ...origin },
    destination,
    commuteId: null,
  });
  router.dismissTo('/results');
}
```

For larger examples, see `chooseSelection` in `packages/shared/src/selection.ts` and `reduceTrip` in `mobile/src/utils/trip/tripMachine.ts`. `reduceTrip` returns the next trip and a list of effects for `useTripController` to run.

## Shared types

Reuse existing types from `@chidock/shared` (`packages/shared/`) wherever possible instead of defining equivalent local types. Check the shared package before adding a new domain type, and use `import type` when importing only types.

## Comments

Keep code comments short. Add one only to explain business logic or a non-obvious reason that the code can't show, such as a Divvy feed quirk or a product rule. Don't write comments that restate the code, narrate steps, or run several lines when one will do.

## Scripts and config files

In scripts and config files, use named steps, descriptive names and plain `if` statements. Avoid dense one-liners.

## String enums

Prefer TypeScript string enums over hardcoded string-literal union types, including key lists passed to `Pick` or `Omit`.

```ts
// Do
enum StationMode {
  Pickup = 'pickup',
  Dropoff = 'dropoff',
}

// Don't
type StationMode = 'pickup' | 'dropoff';
```

- Name members in PascalCase, and keep values that appear in API responses, logs, the database, or env vars unchanged.
- Use plain `enum`, not `const enum` (`isolatedModules` is on).
- Tests that check wire output, such as log JSON, still assert the literal strings.

## Variant lookups

When behavior depends on a kind enum, put each kind's settings in one `Record<Kind, {...}>` instead of repeated `kind === X` checks. This keeps the contract in one place, and the compiler catches missing kinds.

```tsx
// Do
const kinds: Record<ButtonKind, { style: ViewStyle; foreground: string }> = {
  [ButtonKind.Primary]: { style: styles.primary, foreground: colors.onAccent },
  [ButtonKind.Text]: { style: styles.text, foreground: colors.accent },
};

// Don't
<Pressable style={[kind === ButtonKind.Primary && styles.primary, kind === ButtonKind.Text && styles.text]} />
```
