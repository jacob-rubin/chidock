import { execFileSync } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import newman, { type NewmanRunOptions, type NewmanRunSummary } from 'newman';

import { mintAppCheckToken } from '../scripts/smoke/appCheck.js';
import type { AppCheckMintConfig } from '../scripts/smoke/config.js';

export enum PostmanTarget {
  Local = 'local',
  Dev = 'dev',
}

export type Env = Record<string, string | undefined>;

export interface EnvVar {
  key: string;
  value: string;
}

export interface RunConfig {
  collectionPath: string;
  environmentPath: string;
  envVar: EnvVar[];
  appCheck: AppCheckMintConfig | null;
}

export type NewmanRun = (options: NewmanRunOptions) => EventEmitter;
export type Mint = (config: AppCheckMintConfig) => Promise<string>;

export interface RunDeps {
  mint?: Mint;
  newmanRun?: NewmanRun;
  write?: (line: string) => void;
}

export interface TokenDeps {
  mint?: Mint;
  copy?: (text: string) => void;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

const postmanFile = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const COLLECTION_PATH = postmanFile('./chidock-api.postman_collection.json');

const readJson = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

export function parseTarget(arg: string | undefined): PostmanTarget {
  if (arg === undefined) return PostmanTarget.Local;
  const target = Object.values(PostmanTarget).find((value) => value === arg);
  if (!target) throw new Error('Unknown target; use local or dev');
  return target;
}

export function resolveRunConfig(target: PostmanTarget, env: Env): RunConfig {
  const environmentPath = postmanFile(`./${target}.postman_environment.json`);
  const envVar = env.API_URL ? [{ key: 'baseUrl', value: env.API_URL }] : [];
  const appCheck = target === PostmanTarget.Dev ? readMintConfig(environmentPath) : null;
  return { collectionPath: COLLECTION_PATH, environmentPath, envVar, appCheck };
}

function readMintConfig(environmentPath: string): AppCheckMintConfig {
  const { values } = readJson<{ values: EnvVar[] }>(environmentPath);
  const value = (key: string) => {
    const found = values.find((entry) => entry.key === key)?.value;
    if (!found) throw new Error(`Environment file is missing ${key}`);
    return found;
  };
  return {
    appId: value('firebaseAppId'),
    projectId: value('projectId'),
    serviceAccount: value('signerServiceAccount'),
  };
}

interface ItemArgs {
  item: { name: string };
  response?: { code: number };
}

interface ItemResult {
  status?: number;
  failures: string[];
}

const errorCode = (error: unknown) =>
  (error as { code?: unknown } | null)?.code?.toString() ?? 'unknown';

// Newman's reporters print full request URLs, which carry coordinates and search text.
function collect(
  emitter: EventEmitter,
  target: PostmanTarget,
  expectedRequests: number,
  write: (line: string) => void,
): Promise<number> {
  let current: ItemResult = { failures: [] };
  let failed = 0;
  return new Promise((resolve) => {
    emitter.on('request', (error: unknown, args: ItemArgs) => {
      if (error) current.failures.push(`request failed (${errorCode(error)})`);
      else current.status = args.response?.code;
    });
    emitter.on('assertion', (error: unknown, args: { assertion: string }) => {
      if (error) current.failures.push(args.assertion);
    });
    emitter.on('exception', () => current.failures.push('script error'));
    emitter.on('item', (_error: unknown, args: ItemArgs) => {
      const { name } = args.item;
      if (current.failures.length === 0) write(`PASS ${name} (${current.status ?? 'no response'})`);
      for (const failure of current.failures) write(`FAIL ${name}: ${failure}`);
      failed += current.failures.length;
      current = { failures: [] };
    });
    emitter.on('done', (error: unknown, summary?: NewmanRunSummary) => {
      const stats = summary?.run.stats;
      const requests = stats?.requests.total ?? 0;
      const assertions = stats?.assertions.total ?? 0;
      if (error) write('FAIL newman: run did not complete');
      write(`postman ${target}: ${requests} requests, ${assertions} assertions, ${failed} failed`);
      const ok =
        !error && failed === 0 && requests === expectedRequests && !summary?.run.failures.length;
      resolve(ok ? 0 : 1);
    });
  });
}

export async function runPostman(
  target: PostmanTarget,
  env: Env,
  deps: RunDeps = {},
): Promise<number> {
  const write = deps.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const config = resolveRunConfig(target, env);
  const envVar = [...config.envVar];
  if (config.appCheck) {
    try {
      envVar.push({
        key: 'appCheckToken',
        value: await (deps.mint ?? mintAppCheckToken)(config.appCheck),
      });
    } catch {
      write('FAIL app-check-token');
      return 1;
    }
  }
  const expectedRequests = readJson<{ item: unknown[] }>(config.collectionPath).item.length;
  const newmanRun = deps.newmanRun ?? ((options: NewmanRunOptions) => newman.run(options));
  const emitter = newmanRun({
    collection: config.collectionPath,
    environment: config.environmentPath,
    envVar,
    reporters: [],
  });
  return collect(emitter, target, expectedRequests, write);
}

export async function copyToken(env: Env, deps: TokenDeps = {}): Promise<number> {
  const stdout = deps.stdout ?? ((text: string) => process.stdout.write(text));
  const stderr = deps.stderr ?? ((text: string) => process.stderr.write(text));
  const { environmentPath } = resolveRunConfig(PostmanTarget.Dev, env);
  let token: string;
  try {
    token = await (deps.mint ?? mintAppCheckToken)(readMintConfig(environmentPath));
  } catch {
    stderr('FAIL app-check-token\n');
    return 1;
  }
  try {
    (deps.copy ?? copyWithPbcopy)(token);
  } catch {
    stderr('FAIL clipboard: could not run pbcopy\n');
    return 1;
  }
  stdout('App Check token copied to clipboard\n');
  return 0;
}

// macOS clipboard; the token goes through stdin so it never appears in a command line.
function copyWithPbcopy(text: string): void {
  execFileSync('pbcopy', { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
}
