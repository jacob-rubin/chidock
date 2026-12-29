# Code style

Read this before writing code. Formatting and lint rules are enforced by `pnpm lint` (ESLint and Prettier); the rules below are not.

## Readable code and pure functions

Put readability first. Choose clear names and straightforward steps over short or clever code, and give each function one job.

Before handoff, review the diff for confusing names and single-use wrappers that only forward arguments. Rename or inline them where that makes the flow easier to follow.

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

Default to no comments, including in tests. Complexity alone doesn't justify a comment. Try clearer names or simpler control flow first.

Add a comment only when the code can't express a constraint and a future reader would likely introduce a bug without knowing it. Use one short sentence to explain why the constraint matters, such as what would break if a Divvy feed quirk were ignored.

Skip section labels, step-by-step narration, change history and summaries of functions, types or tests. Before finishing, review each comment you added. If you can't name the mistake it prevents, delete it.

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
