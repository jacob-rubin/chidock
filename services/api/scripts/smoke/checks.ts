import { setTimeout as delay } from 'node:timers/promises';

import { APP_CHECK_HEADER_NAME } from '../../src/appCheck.js';
import { ErrorCode } from '../../src/errors.js';
import { TripOutcome } from '../../src/trip/types.js';
import { SmokeConfigError, loadSmokeConfig } from './config.js';
import type { AppCheckMintConfig, SmokeConfig } from './config.js';

export enum SmokeCheck {
  Config = 'config',
  Health = 'health',
  AppCheckRequired = 'app-check-required',
  AppCheckToken = 'app-check-token',
  Nearby = 'nearby',
  Trip = 'trip',
  PlacesSearch = 'places-search',
  NewData = 'new-data',
}

export interface SmokeDeps {
  /** Called only when App Check is expected. */
  mintAppCheckToken: (config: AppCheckMintConfig) => Promise<string>;
  write: (line: string) => void;
  timeoutMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<unknown>;
}

const DEFAULT_TIMEOUT_MS = 15_000;
/** Refresh requests can run for 50 seconds, so earlier data may come from the previous version. */
const OLD_REQUEST_SECONDS = 60;
const NEW_DATA_RETRY_SECONDS = 15;
const CITY_CENTER = { lat: '41.8781', lng: '-87.6298' };
const NEARBY_QUERY = { ...CITY_CENTER, mode: 'pickup' };
const TRIP_QUERY = { from: '41.8781,-87.6298', to: '41.8917,-87.6086' };
const PLACES_QUERY = { q: 'navy' };
const PASSING_OUTCOMES = new Set<string>([TripOutcome.Ok, TripOutcome.WalkInstead]);
const KNOWN_OUTCOMES = new Set<string>(Object.values(TripOutcome));
const SAFE_CODE = /^[A-Za-z0-9_./-]{1,64}$/;

/** Failure reasons are written by this script, so they never carry URLs, tokens, or SDK text. */
class CheckFailure extends Error {}

interface Step {
  name: SmokeCheck;
  run: () => Promise<string | undefined>;
  silent?: boolean;
}

interface ApiResponse {
  status: number;
  body: unknown;
}

function safeCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && SAFE_CODE.test(code) ? code : undefined;
}

function errorKind(error: unknown): string {
  return safeCode(error) ?? (error instanceof Error ? error.name : 'unknown error');
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
}

function field(body: unknown, ...path: string[]): unknown {
  let value = body;
  for (const key of path) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

function expectStatus({ status }: ApiResponse, expected: number): void {
  if (status !== expected) throw new CheckFailure(`expected ${expected}, got ${status}`);
}

export async function runSmoke(config: SmokeConfig, deps: SmokeDeps): Promise<number> {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let token: string | undefined;

  async function get(path: string, query: Record<string, string> = {}): Promise<ApiResponse> {
    const url = new URL(path, config.apiUrl);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const headers: Record<string, string> = token ? { [APP_CHECK_HEADER_NAME]: token } : {};
    let response: Response;
    try {
      response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      if (isTimeout(error)) throw new CheckFailure('request timed out');
      throw new CheckFailure(
        `request failed (${safeCode(field(error, 'cause')) ?? errorKind(error)})`,
      );
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (isTimeout(error)) throw new CheckFailure('request timed out');
      body = undefined;
    }
    return { status: response.status, body };
  }

  const steps: Step[] = [
    {
      name: SmokeCheck.Health,
      run: async () => {
        const response = await get('/health');
        if (response.status !== 200 || field(response.body, 'ok') !== true) {
          throw new CheckFailure(`expected 200 with ok: true, got ${response.status}`);
        }
        return undefined;
      },
    },
  ];

  const appCheck = config.appCheck;
  if (appCheck) {
    steps.push(
      {
        name: SmokeCheck.AppCheckRequired,
        run: async () => {
          const response = await get('/v1/stations/nearby', NEARBY_QUERY);
          if (
            response.status !== 401 ||
            field(response.body, 'error', 'code') !== ErrorCode.AppCheckRequired
          ) {
            throw new CheckFailure(
              `expected 401 ${ErrorCode.AppCheckRequired}, got ${response.status}`,
            );
          }
          return undefined;
        },
      },
      {
        name: SmokeCheck.AppCheckToken,
        silent: true,
        run: async () => {
          try {
            token = await deps.mintAppCheckToken(appCheck);
          } catch (error) {
            throw new CheckFailure(`token minting failed (${errorKind(error)})`);
          }
          return undefined;
        },
      },
    );
  }

  steps.push(
    {
      name: SmokeCheck.Nearby,
      run: async () => {
        const response = await get('/v1/stations/nearby', NEARBY_QUERY);
        expectStatus(response, 200);
        const stations = field(response.body, 'stations');
        const age = field(response.body, 'snapshot', 'ageSeconds');
        if (!Array.isArray(stations) || stations.length === 0) {
          throw new CheckFailure('no stations returned');
        }
        if (typeof age !== 'number') throw new CheckFailure('snapshot age missing');
        if (age > config.maxSnapshotAgeSeconds) {
          throw new CheckFailure(`snapshot age ${age}s exceeds ${config.maxSnapshotAgeSeconds}s`);
        }
        return `stations=${stations.length}, snapshotAge=${age}s`;
      },
    },
    {
      name: SmokeCheck.Trip,
      run: async () => {
        const response = await get('/v1/trip', TRIP_QUERY);
        expectStatus(response, 200);
        const outcome = field(response.body, 'outcome');
        if (typeof outcome !== 'string' || !KNOWN_OUTCOMES.has(outcome)) {
          throw new CheckFailure('unexpected outcome');
        }
        if (!PASSING_OUTCOMES.has(outcome)) throw new CheckFailure(`unexpected outcome ${outcome}`);
        return `outcome=${outcome}`;
      },
    },
    {
      name: SmokeCheck.PlacesSearch,
      run: async () => {
        expectStatus(await get('/v1/places/search', PLACES_QUERY), 200);
        return undefined;
      },
    },
  );

  for (const { name, run, silent } of steps) {
    let detail: string | undefined;
    try {
      detail = await run();
    } catch (error) {
      const reason = error instanceof CheckFailure ? error.message : errorKind(error);
      deps.write(`FAIL ${name}: ${reason}`);
      return 1;
    }
    if (!silent) deps.write(detail ? `PASS ${name} (${detail})` : `PASS ${name}`);
  }
  return 0;
}

/** Repeats the checks until the API serves data fetched after this call by the current refresh service. */
async function waitForNewData(
  config: SmokeConfig,
  deps: SmokeDeps,
  timeoutSeconds: number,
): Promise<number> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? delay;
  const startedAt = now();
  const elapsedSeconds = () => Math.floor((now() - startedAt) / 1000);

  await sleep((OLD_REQUEST_SECONDS + NEW_DATA_RETRY_SECONDS) * 1000);
  for (;;) {
    const maxSnapshotAgeSeconds = elapsedSeconds() - OLD_REQUEST_SECONDS;
    if ((await runSmoke({ ...config, maxSnapshotAgeSeconds }, deps)) === 0) {
      deps.write(`PASS ${SmokeCheck.NewData}`);
      return 0;
    }
    if (elapsedSeconds() + NEW_DATA_RETRY_SECONDS > timeoutSeconds) {
      deps.write(`FAIL ${SmokeCheck.NewData}: no new station data within ${timeoutSeconds}s`);
      return 1;
    }
    deps.write(`WAIT ${SmokeCheck.NewData} (${elapsedSeconds()}s elapsed)`);
    await sleep(NEW_DATA_RETRY_SECONDS * 1000);
  }
}

export async function runSmokeFromEnv(
  env: Record<string, string | undefined>,
  deps: SmokeDeps,
): Promise<number> {
  let config: SmokeConfig;
  try {
    config = loadSmokeConfig(env);
  } catch (error) {
    if (!(error instanceof SmokeConfigError)) throw error;
    deps.write(`FAIL ${SmokeCheck.Config}: ${error.message}`);
    return 1;
  }
  return config.newDataTimeoutSeconds === undefined
    ? runSmoke(config, deps)
    : waitForNewData(config, deps, config.newDataTimeoutSeconds);
}
