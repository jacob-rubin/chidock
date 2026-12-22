import { z } from 'zod';

export class SmokeConfigError extends Error {
  override name = 'SmokeConfigError';
}

export interface AppCheckMintConfig {
  appId: string;
  projectId: string;
  serviceAccount: string;
}

export interface SmokeConfig {
  apiUrl: URL;
  /** Null when the API under test does not enforce App Check. */
  appCheck: AppCheckMintConfig | null;
  maxSnapshotAgeSeconds: number;
  /** How long to wait for station data fetched after the run starts; unset runs the checks once. */
  newDataTimeoutSeconds?: number;
}

const BaseEnv = {
  API_URL: z.url({ protocol: /^https?$/ }),
  SMOKE_MAX_SNAPSHOT_AGE_SECONDS: z.coerce.number().int().positive().default(600),
  SMOKE_WAIT_FOR_NEW_DATA_SECONDS: z.coerce.number().int().positive().optional(),
};

const EnvSchema = z.discriminatedUnion('SMOKE_EXPECT_APP_CHECK', [
  z.object({
    ...BaseEnv,
    SMOKE_EXPECT_APP_CHECK: z.literal('true'),
    FIREBASE_IOS_APP_ID: z.string(),
    GCP_PROJECT_ID: z.string(),
    SMOKE_SERVICE_ACCOUNT: z.string(),
  }),
  z.object({ ...BaseEnv, SMOKE_EXPECT_APP_CHECK: z.literal('false') }),
]);

/** Error messages name variables, never their values. */
export function loadSmokeConfig(env: Record<string, string | undefined>): SmokeConfig {
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  const result = EnvSchema.safeParse({ SMOKE_EXPECT_APP_CHECK: 'true', ...present });
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new SmokeConfigError(`Invalid or missing configuration: ${names.join(', ')}`);
  }
  const e = result.data;
  return {
    apiUrl: new URL(e.API_URL),
    appCheck:
      e.SMOKE_EXPECT_APP_CHECK === 'true'
        ? {
            appId: e.FIREBASE_IOS_APP_ID,
            projectId: e.GCP_PROJECT_ID,
            serviceAccount: e.SMOKE_SERVICE_ACCOUNT,
          }
        : null,
    maxSnapshotAgeSeconds: e.SMOKE_MAX_SNAPSHOT_AGE_SECONDS,
    newDataTimeoutSeconds: e.SMOKE_WAIT_FOR_NEW_DATA_SECONDS,
  };
}
