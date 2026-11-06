# EP-00: Monorepo foundation

- **Depends on:** none
- **Branch:** `codex/ep-00-monorepo-foundation`
- **Owns:** root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` (created here), `.npmrc`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.nvmrc`, `.gitignore`, `firebase.json`; package shells (`package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`, one placeholder source file, one placeholder test) in `packages/shared`, `services/api`, `services/refresh-job`
- **May also edit:** nothing else
- **Human steps:** No

## Purpose / Big Picture

ChiDock's backend is a TypeScript monorepo: a shared library (`packages/shared`) used by two deployable services, the API (`services/api`) and the station refresh job (`services/refresh-job`). This plan creates the empty but fully wired workspace so that every later plan only adds code inside its own package and never has to touch root configuration.

After this plan, a fresh clone can run `pnpm install && pnpm lint && pnpm typecheck && pnpm test` and everything passes. A service can import from `@chidock/shared` and run the TypeScript source directly in tests and local development without building it first.

## Progress

- [x] (2026-10-16 20:24Z) Created `codex/ep-00-monorepo-foundation` from `main` at `ee536ee`; Node v26.11.1 (sandbox shell) and pnpm 11.25.0. Red baseline: `pnpm test` and `pnpm lint` exit 1 with `ERR_PNPM_NO_IMPORTER_MANIFEST_FOUND`.
- [x] (2026-10-16 20:25Z) Root `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`.
- [x] (2026-10-16 20:25Z) `tsconfig.base.json` with the `@chidock/source` custom condition.
- [x] (2026-10-16 20:25Z) ESLint flat config and Prettier config.
- [x] (2026-10-16 20:25Z) `.gitignore` additions and `firebase.json`.
- [x] (2026-10-16 20:26Z) Installed root dev dependencies and generated `pnpm-lock.yaml` (TypeScript pinned to `~6.0.3`, `vite` added; see Decision Log).
- [x] (2026-10-16 20:26Z) Package shell `packages/shared` with a placeholder export and test.
- [x] (2026-10-16 20:26Z) Package shells `services/api` and `services/refresh-job`, each with a test that imports `@chidock/shared`. Red: with no custom condition in `services/api/vitest.config.ts` and no `packages/shared/dist`, the test failed with `Failed to resolve entry for package "@chidock/shared"`. Green: adding the `@chidock/source` conditions made all three test files pass.
- [x] (2026-10-16 20:28Z) Ran all six validation checks (evidence in Artifacts and Notes); verified `engineStrict` and the ESLint unused-variable rule with temporary probes.
- [x] (2026-10-16 20:30Z) Recorded versions; set the index status to `done`.
- [x] (2026-10-16 20:31Z) Opened pull request https://github.com/jacob-rubin/chidock/pull/4.

## Surprises & Discoveries

- `typescript@latest` is 7.0.2 (the native compiler), but `typescript-eslint@8.71.2` declares `peerDependencies.typescript: ">=4.8.4 <6.1.0"`. `pnpm peers check` reported `✕ unmet peer typescript  Installed: 7.0.2`. TypeScript 7's `typescript` package exposes only `./lib/version.cjs` and an unstable API, not the compiler API typescript-eslint needs.
- pnpm 11 replaced `onlyBuiltDependencies` with an `allowBuilds` map in `pnpm-workspace.yaml`. The first install failed with `[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: esbuild@0.28.2, protobufjs@7.6.6, re2@1.27.0` and wrote placeholder entries (`esbuild: set this to true or false`).
- pnpm 11 reads only registry and auth settings from `.npmrc`. With only `engine-strict=true` there, `pnpm config get engineStrict` printed `undefined`. After adding `engineStrict: true` to `pnpm-workspace.yaml`, it printed `true`, and temporarily setting `engines.node` to `>=99` made `pnpm install` fail with the engines error.
- `vitest/config` does not re-export Vite's `defaultServerConditions` or `defaultClientConditions`, and `vite` is not resolvable from package directories under pnpm's strict layout unless it is a direct dependency.
- `eslint@9.39.5` installs with `[WARN] deprecated ... This version is no longer supported` because ESLint 10 is current. The plan names `eslint@^9`, so it stays on 9 here.
- Agent-sandbox quirks, not repo problems: inside the Codex sandbox, pnpm could not open its global store and created a stray `.pnpm-store/` in the repo root (deleted). `pnpm dev:api` crashed with `EMFILE: too many open files, watch` because the sandbox blocks file watchers, but it ran correctly outside the sandbox. The unsandboxed shell runs Node v24.19.0; the sandbox shell runs v26.11.1.

## Decision Log

- Decision: pin `typescript` to `~6.0.3` instead of the latest release (7.0.2). Rationale: `typescript-eslint` 8 supports only `<6.1.0`, and the plan requires typescript-eslint. `~` keeps future installs within 6.0.x. Revisit when typescript-eslint supports TypeScript 7. Date: 2026-10-16.
- Decision: add `vite@^8` as a root dev dependency (it dedupes to the same 8.3.4 Vitest uses). Rationale: each `vitest.config.ts` imports `defaultServerConditions` and `defaultClientConditions` from `vite` as this plan specifies, and pnpm's strict layout requires a direct dependency for that import. Date: 2026-10-16.
- Decision: configure dependency builds through pnpm 11's `allowBuilds` (`esbuild: true`, `protobufjs: false`, `re2: false`) instead of `onlyBuiltDependencies`. Rationale: `onlyBuiltDependencies` is the pnpm 10 name. esbuild's postinstall verifies the binary used by Vite and tsx. protobufjs's postinstall is only a version check, and re2 is an optional native build inside firebase-tools; `firebase --version` works without either. Date: 2026-10-16.
- Decision: keep `.npmrc` with `engine-strict=true` and also set `engineStrict: true` in `pnpm-workspace.yaml`. Rationale: pnpm 11 ignores non-auth `.npmrc` settings. EP-05's Dockerfile copies `.npmrc`, so the file must exist. Date: 2026-10-16.
- Decision: also ignore `.pnpm-store/` in `.gitignore`. Rationale: when pnpm cannot reach its global store (as in agent sandboxes), it creates a store in the repo root, which must never be committed. `.gitignore` is owned by this plan. Date: 2026-10-16.
- Decision: ignore `gha-creds-*.json` from the foundation onward. Rationale: GitHub Actions federation generates temporary credential files; the owner revised CI/CD on 2026-10-16. EP-05 also excludes them from Docker contexts. Implementation remains not started. Date: 2026-10-16.

- Decision: run each package's own Vitest from root scripts (`pnpm -r run test`) instead of a root Vitest workspace file. Rationale: `vitest.workspace.ts` is deprecated in recent Vitest releases, and per-package configs keep each plan inside its own directory. Date: 2026-10-13.
- Decision: resolve `@chidock/shared` to TypeScript source through a custom export condition named `@chidock/source`, and to compiled `dist/` otherwise. Rationale: tests and local runs need no build step, while production images use compiled JavaScript. Date: 2026-10-13.
- Decision: Prettier checks code and config files only (`ts`, `js`, `json`, `yaml`), not Markdown. Rationale: the hand-written docs in `docs/` would otherwise be reformatted. Date: 2026-10-13.
- Decision: the EP-05 handoff now uses Google Cloud Buildpacks through `pack` on GitHub Actions. Its staged context preserves the workspace, including `pnpm-workspace.yaml`, and generates a credential-free `.npmrc`; it excludes generated credentials. The earlier Dockerfile/context decision entries above remain historical and are superseded for image construction by EP-05's 2026-11-01 owner decision. Rationale: owner requested an ExecPlan-only build-method revision; foundation implementation and completion status are unchanged. Date: 2026-11-01.

## Outcomes & Retrospective

Completed 2026-10-16. The workspace is fully wired. A clean copy passes `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. Both services import `@chidock/shared` from TypeScript source through the `@chidock/source` condition in Vitest and in Node (`--conditions=@chidock/source`), with no build of the shared package. The primary approach worked, so neither fallback in Validation and Acceptance (conditions-only or `resolve.alias`) was needed.

Not achieved as written: "latest" TypeScript (held at 6.0.x for typescript-eslint compatibility) and the pnpm 10 `onlyBuiltDependencies` setting (pnpm 11 uses `allowBuilds`).

Lessons: pnpm 11 moved most settings from `.npmrc` into `pnpm-workspace.yaml`, so later plans should put pnpm settings there. When upgrading TypeScript, check typescript-eslint's peer range first.

## Context and Orientation

The repo currently contains only documentation: `README.md`, `AGENTS.md`, `CLAUDE.md` (which includes `AGENTS.md`), an empty `.gitignore`, and `docs/` (product spec, architecture, Divvy API notes, `docs/TECHNICAL_DECISIONS.md`, and these ExecPlans). There is no code yet.

Terms:

- **pnpm workspace:** one repository holding several npm packages that depend on each other. `pnpm -r run <script>` runs a script in every package that defines it, in dependency order.
- **Custom export condition:** a key in a package's `exports` map that Node, TypeScript, and Vitest can be told to prefer. Here, `@chidock/source` points at `src/index.ts` so workspace consumers use the TypeScript source directly.
- **Firestore emulator:** a local Firestore server started by the Firebase CLI (`firebase-tools`), used by integration tests in EP-02 and EP-03. It needs Java 21, which is not installed on the developer machine yet (`brew install openjdk@21`). This plan only adds the `firebase.json` config and the `firebase-tools` dev dependency; it does not run the emulator.

Decisions this plan implements (from `docs/TECHNICAL_DECISIONS.md`): Node.js 24 LTS (TD-07), TypeScript strict ESM (TD-07), pnpm workspaces, Vitest, ESLint flat config, Prettier (TD-09), and the repo layout (TD-10).

The developer machine has Node 26 and pnpm 11. Node 26 satisfies `engines.node >=24`. Pin `packageManager` to the installed pnpm version.

## Plan of Work

1. **Root package.** Create `package.json` with `"name": "chidock"`, `"private": true`, `"type": "module"`, `"engines": { "node": ">=24" }`, `"packageManager": "pnpm@<output of pnpm --version>"`, and exactly these scripts, so later plans never edit root scripts:

   | Script | Command |
   | --- | --- |
   | `build` | `pnpm -r run build` |
   | `lint` | `eslint . && prettier --check "**/*.{ts,js,mjs,json,yaml,yml}"` |
   | `format` | `prettier --write "**/*.{ts,js,mjs,json,yaml,yml}"` |
   | `typecheck` | `pnpm -r run typecheck` |
   | `test` | `pnpm -r run test` |
   | `test:integration` | `pnpm -r --if-present run test:integration` |
   | `dev:api` | `pnpm --filter @chidock/api run dev` |
   | `job:run` | `pnpm --filter @chidock/refresh-job run start:local` |
   | `openapi` | `pnpm --filter @chidock/api run openapi` |

   Root dev dependencies: `typescript` (latest stable), `@types/node@^24`, `eslint@^9`, `@eslint/js@^9`, `typescript-eslint` (latest), `eslint-config-prettier` (latest), `prettier@^3`, `vitest` (latest), `tsx` (latest), `firebase-tools` (latest). Because pnpm adds the workspace root's `node_modules/.bin` to `PATH` for package scripts, packages can call `tsc`, `vitest`, `tsx`, and `firebase` without declaring them again.

2. **Workspace files.** `pnpm-workspace.yaml` lists `packages/*` and `services/*`. If `pnpm install` warns that a dependency's build scripts were ignored (for example `esbuild`), add it to `onlyBuiltDependencies` in `pnpm-workspace.yaml` (pnpm 10+ setting) and record it. `.npmrc` contains `engine-strict=true`. `.nvmrc` contains `24`.

3. **TypeScript base.** `tsconfig.base.json` compiler options: `target: "ES2024"`, `lib: ["ES2024"]`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `isolatedModules: true`, `verbatimModuleSyntax: true`, `esModuleInterop: true`, `resolveJsonModule: true`, `skipLibCheck: true`, `forceConsistentCasingInFileNames: true`, `declaration: true`, `sourceMap: true`, `types: ["node"]`, `customConditions: ["@chidock/source"]`. Relative imports in source use the `.js` extension (NodeNext rule).

4. **Lint and format.** `eslint.config.js` (flat config): `@eslint/js` recommended, `typescript-eslint` recommended, then `eslint-config-prettier`; ignore `**/dist/**`, `**/coverage/**`, `**/node_modules/**`, `terraform/**`, `docs/**`. Allow unused variables prefixed with `_`. `.prettierrc.json`: `{ "singleQuote": true, "trailingComma": "all", "printWidth": 100 }`. `.prettierignore`: `pnpm-lock.yaml`, `**/dist`, `**/coverage`, `docs/api`, `terraform/**/.terraform`.

5. **Git ignore.** Add to `.gitignore`: `node_modules/`, `dist/`, `coverage/`, `.env`, `.env.*`, `.terraform/`, `*.tfstate`, `*.tfstate.*`, `*.tfvars`, `!*.tfvars.example`, `*_override.tf`, `crash.log`, `firebase-debug.log`, `firestore-debug.log`, `ui-debug.log`, `.firebase/`, `.DS_Store`, `gha-creds-*.json`. Do not ignore `.terraform.lock.hcl` (it is committed).

6. **Firebase emulator config.** `firebase.json`:

   ```json
   {
     "emulators": {
       "firestore": { "host": "127.0.0.1", "port": 8080 },
       "ui": { "enabled": false },
       "singleProjectMode": true
     }
   }
   ```

   Integration tests always use the project ID `demo-chidock`. Firebase treats `demo-` IDs as offline-only, so no real project is touched.

7. **Package shells.** Create three packages:

   | Directory | Name | Placeholder source | Placeholder test |
   | --- | --- | --- | --- |
   | `packages/shared` | `@chidock/shared` | `src/index.ts`: `export const SHARED_PACKAGE_NAME = '@chidock/shared';` | `test/index.test.ts` checks the constant |
   | `services/api` | `@chidock/api` | `src/server.ts`: imports `SHARED_PACKAGE_NAME` and exports `describeService()` returning `'api uses @chidock/shared'` | `test/placeholder.test.ts` checks `describeService()` |
   | `services/refresh-job` | `@chidock/refresh-job` | `src/main.ts`: same pattern, `describeJob()` | `test/placeholder.test.ts` checks `describeJob()` |

   Every package has `"private": true`, `"type": "module"`, and:

   - `tsconfig.json`: extends `../../tsconfig.base.json`, `include: ["src", "test", "*.config.ts"]`, `compilerOptions.noEmit: true`.
   - `tsconfig.build.json`: extends `../../tsconfig.base.json`, `include: ["src"]`, `rootDir: "src"`, `outDir: "dist"`.
   - `vitest.config.ts`: `include: ['test/**/*.test.ts']`, `exclude: ['test/integration/**', '**/node_modules/**']`, `environment: 'node'`, and resolve conditions that put `'@chidock/source'` first. Set both `resolve.conditions` and `ssr.resolve.conditions`; include Vite's defaults (`defaultServerConditions` / `defaultClientConditions` exported by `vite`, if available) after the custom condition so other packages still resolve.

   Scripts in every package: `build: tsc -p tsconfig.build.json`, `typecheck: tsc -p tsconfig.json`, `test: vitest run`.

   `packages/shared/package.json` also has:

   ```json
   "exports": {
     ".": {
       "@chidock/source": "./src/index.ts",
       "types": "./dist/index.d.ts",
       "default": "./dist/index.js"
     },
     "./testing": {
       "@chidock/source": "./src/testing/index.ts",
       "types": "./dist/testing/index.d.ts",
       "default": "./dist/testing/index.js"
     }
   },
   "files": ["dist", "src"]
   ```

   Create `packages/shared/src/testing/index.ts` with `export {};` so the `./testing` export resolves (EP-01 fills it).

   Both services depend on `"@chidock/shared": "workspace:*"`. Service-specific scripts (placeholders until later plans replace them):

   - `services/api`: `dev: node --conditions=@chidock/source --watch --import tsx src/server.ts`, `start: node dist/server.js`, `openapi: node -e "console.log('openapi: implemented in EP-03')"`.
   - `services/refresh-job`: `start:local: node --conditions=@chidock/source --import tsx src/main.ts`, `start: node dist/main.js`.

8. **Install and verify.** Run `pnpm install`, then the validation commands below. Commit `pnpm-lock.yaml`.

9. **Index.** Set EP-00 to `done` in `docs/exec-plans/README.md`.

## Concrete Steps

From the repo root `/Users/jacobrubin/Desktop/chidock` (or your clone):

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-00-monorepo-foundation
node --version        # expect v24.x or newer
pnpm --version        # use this exact value in packageManager
# ...create the files described above...
pnpm add -Dw typescript @types/node@^24 eslint@^9 @eslint/js@^9 typescript-eslint eslint-config-prettier prettier@^3 vitest tsx firebase-tools
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Expected: `pnpm test` reports three passing test files (one per package) and `pnpm build` produces `dist/` in all three packages. `firebase-tools` is large; if the install is slow, keep waiting rather than removing it.

If the network is unavailable in the sandbox, stop and request it; this plan cannot finish without installing packages.

## Validation and Acceptance

All of these must hold:

1. `pnpm install --frozen-lockfile` succeeds on a clean checkout.
2. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` all exit 0.
3. `services/api/test/placeholder.test.ts` imports `@chidock/shared` while `packages/shared/dist` does **not** exist. Prove it: `rm -rf packages/shared/dist && pnpm --filter @chidock/api test` passes.
4. `pnpm dev:api` and `pnpm job:run` start without module-resolution errors. The placeholders exit immediately; that is fine.
5. `pnpm test:integration` exits 0 (no package defines it yet, and `--if-present` skips them).
6. `git status` shows no ignored artifacts staged (`node_modules`, `dist`).

If check 3 fails because Vitest does not honor the custom condition, try the alternatives in this order, recording the outcome in the Decision Log: (a) set the condition through `resolve.conditions` only; (b) add a `resolve.alias` mapping `@chidock/shared` to `../../packages/shared/src/index.ts` and `@chidock/shared/testing` to `../../packages/shared/src/testing/index.ts`. Do not fall back to "build shared first".

## Idempotence and Recovery

All steps are file creation and package installation; re-running them is safe. If `pnpm install` leaves a broken state, delete `node_modules` in the root and in each package, then run `pnpm install` again. Nothing here touches cloud resources.

## Artifacts and Notes

Exact versions installed (from `pnpm list -r --depth 0`, pnpm 11.25.0):

```text
chidock (root) devDependencies:
@eslint/js@9.39.5            eslint@9.39.5              eslint-config-prettier@10.1.8
@types/node@24.19.2          firebase-tools@15.34.0     prettier@3.9.10
tsx@4.23.15                  typescript@6.0.3           typescript-eslint@8.71.2
vite@8.3.4                   vitest@5.0.5
@chidock/api, @chidock/refresh-job: @chidock/shared@link:../../packages/shared
```

Red, before the custom condition was added to `services/api/vitest.config.ts` (no `packages/shared/dist`):

```text
 FAIL  test/placeholder.test.ts [ test/placeholder.test.ts ]
Error: Failed to resolve entry for package "@chidock/shared". The package may have incorrect main/module/exports specified in its package.json.
 ❯ src/server.ts:1:1
```

Validation results (2026-10-16):

```text
1. /tmp clean copy: pnpm install --frozen-lockfile -> Done, exit 0; lint=0 typecheck=0 test=0 build=0
2. pnpm lint -> "All matched files use Prettier code style!"; typecheck, test, build exit 0;
   build emits dist/ in packages/shared (incl. dist/testing), services/api, services/refresh-job
3. rm -rf packages/shared/dist && pnpm --filter @chidock/api test -> Test Files 1 passed (1), exit 0
4. pnpm dev:api -> "Completed running 'src/server.ts'. Waiting for file changes before restarting..."
   pnpm job:run -> exit 0, no module-resolution errors
5. pnpm test:integration -> "Scope: 3 of 4 workspace projects", exit 0
6. git status: only source/config files untracked; node_modules/ and dist/ are ignored
```

Extra checks: an ESLint probe file with `const unusedProbe = 1; const _ignoredProbe = 2;` reported only `'unusedProbe' is assigned a value but never used`. Setting `engines.node` to `>=99` made `pnpm install` fail with the engines error.

Example of the expected test summary:

```text
packages/shared test:  ✓ test/index.test.ts (1 test)
services/api test:  ✓ test/placeholder.test.ts (1 test)
services/refresh-job test:  ✓ test/placeholder.test.ts (1 test)
```

## Interfaces and Dependencies

- **Depends on:** nothing.
- **Provides to later plans:**
  - Root scripts: `build`, `lint`, `format`, `typecheck`, `test`, `test:integration`, `dev:api`, `job:run`, `openapi`. Later plans change behavior only by editing package-level scripts in packages they own.
  - Package names: `@chidock/shared` (with the `.` and `./testing` exports), `@chidock/api`, `@chidock/refresh-job`.
  - Package-level script names the root relies on: `build`, `typecheck`, `test`, optional `test:integration`, `dev` and `openapi` (api), `start:local` (refresh-job), `start` (both services).
  - Entry points: `services/api/src/server.ts` (compiled to `dist/server.js`) and `services/refresh-job/src/main.ts` (compiled to `dist/main.js`). EP-05's Google Buildpacks images launch `node services/api/dist/server.js` and `node services/refresh-job/dist/main.js` from the workspace root and resolve compiled `@chidock/shared` through workspace links.
  - `firebase.json` with the Firestore emulator on `127.0.0.1:8080`; integration tests use project `demo-chidock`.
  - The root dev dependency `firebase-tools`, so packages can run `firebase emulators:exec`.
