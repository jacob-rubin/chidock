# Code style

Read this before writing code. Formatting and lint rules are enforced by `pnpm lint` (ESLint and Prettier); the rules below are not.

## Comments

Keep code comments short. Add one only to explain business logic or a non-obvious reason that the code can't show, such as a Divvy feed quirk or a product rule. Don't write comments that restate the code, narrate steps, or run several lines when one will do.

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

- Name members in PascalCase, and keep values that appear in API responses, logs, Firestore, or env vars unchanged.
- Use plain `enum`, not `const enum` (`isolatedModules` is on).
- Tests that check wire output, such as log JSON, still assert the literal strings.
