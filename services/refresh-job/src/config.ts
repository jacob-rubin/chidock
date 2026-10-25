import { defaultSnapshotFilePath } from '@chidock/shared';
import { z } from 'zod';

import { RefreshError, RefreshReason } from './errors.js';

export const DEFAULT_STATION_INFORMATION_URL =
  'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json';
export const DEFAULT_STATION_STATUS_URL =
  'https://gbfs.lyft.com/gbfs/2.3/chi/en/station_status.json';
export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

export enum SnapshotWriterKind {
  Firestore = 'firestore',
  File = 'file',
}

export interface JobConfig {
  snapshotWriter: SnapshotWriterKind;
  /** Always set when `snapshotWriter` is `firestore`. */
  gcpProjectId: string | undefined;
  snapshotFile: string;
  stationInformationUrl: string;
  stationStatusUrl: string;
  fetchTimeoutMs: number;
}

const feedUrl = (fallback: string) => z.url({ protocol: /^https?$/ }).default(fallback);

const EnvSchema = z
  .object({
    SNAPSHOT_WRITER: z.enum(SnapshotWriterKind).default(SnapshotWriterKind.Firestore),
    GCP_PROJECT_ID: z.string().optional(),
    SNAPSHOT_FILE: z.string().min(1).optional(),
    GBFS_STATION_INFORMATION_URL: feedUrl(DEFAULT_STATION_INFORMATION_URL),
    GBFS_STATION_STATUS_URL: feedUrl(DEFAULT_STATION_STATUS_URL),
    FETCH_TIMEOUT_MS: z
      .string()
      .regex(/^\d+$/, 'must be a positive integer')
      .transform(Number)
      .pipe(z.int().positive())
      .optional(),
  })
  .superRefine((env, ctx) => {
    if (env.SNAPSHOT_WRITER === SnapshotWriterKind.Firestore && !env.GCP_PROJECT_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['GCP_PROJECT_ID'],
        message: 'required when SNAPSHOT_WRITER is firestore',
      });
    }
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
  const e = parsed.data;
  return {
    snapshotWriter: e.SNAPSHOT_WRITER,
    gcpProjectId: e.GCP_PROJECT_ID || undefined,
    snapshotFile: e.SNAPSHOT_FILE ?? defaultSnapshotFilePath(),
    stationInformationUrl: e.GBFS_STATION_INFORMATION_URL,
    stationStatusUrl: e.GBFS_STATION_STATUS_URL,
    fetchTimeoutMs: e.FETCH_TIMEOUT_MS ?? DEFAULT_FETCH_TIMEOUT_MS,
  };
}
