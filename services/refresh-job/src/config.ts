import { loadDatabaseSettings, type DatabaseSettings } from '@chidock/shared/db';
import { z } from 'zod';

import { RefreshError, RefreshReason } from './errors.js';

export const DEFAULT_STATION_INFORMATION_URL =
  'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json';
export const DEFAULT_STATION_STATUS_URL =
  'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json';
export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

export interface JobConfig {
  database: DatabaseSettings;
  stationInformationUrl: string;
  stationStatusUrl: string;
  fetchTimeoutMs: number;
}

const feedUrl = (fallback: string) => z.url({ protocol: /^https?$/ }).default(fallback);

const EnvSchema = z.object({
  GBFS_STATION_INFORMATION_URL: feedUrl(DEFAULT_STATION_INFORMATION_URL),
  GBFS_STATION_STATUS_URL: feedUrl(DEFAULT_STATION_STATUS_URL),
  FETCH_TIMEOUT_MS: z
    .string()
    .regex(/^\d+$/, 'must be a positive integer')
    .transform(Number)
    .pipe(z.int().positive())
    .optional(),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): JobConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new RefreshError(
      RefreshReason.InvalidConfig,
      `invalid configuration: ${problems.join('; ')}`,
    );
  }
  try {
    return {
      database: loadDatabaseSettings(env),
      stationInformationUrl: parsed.data.GBFS_STATION_INFORMATION_URL,
      stationStatusUrl: parsed.data.GBFS_STATION_STATUS_URL,
      fetchTimeoutMs: parsed.data.FETCH_TIMEOUT_MS ?? DEFAULT_FETCH_TIMEOUT_MS,
    };
  } catch (error) {
    throw new RefreshError(
      RefreshReason.InvalidConfig,
      `invalid configuration: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
