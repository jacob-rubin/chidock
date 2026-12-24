# Code style

Read this before writing code. Formatting and lint rules are enforced by `pnpm lint` (ESLint and Prettier); the rules below are not.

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
