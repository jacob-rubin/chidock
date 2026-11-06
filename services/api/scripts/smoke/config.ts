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
}

const EnvSchema = z
  .object({
    API_URL: z.url({ protocol: /^https?$/ }),
    SMOKE_EXPECT_APP_CHECK: z.enum(['true', 'false']).default('true'),
    FIREBASE_IOS_APP_ID: z.string().optional(),
    GCP_PROJECT_ID: z.string().optional(),
    SMOKE_SERVICE_ACCOUNT: z.string().optional(),
    SMOKE_MAX_SNAPSHOT_AGE_SECONDS: z.coerce.number().int().positive().default(600),
  })
  .superRefine((env, ctx) => {
    if (env.SMOKE_EXPECT_APP_CHECK === 'false') return;
    for (const name of [
      'FIREBASE_IOS_APP_ID',
      'GCP_PROJECT_ID',
      'SMOKE_SERVICE_ACCOUNT',
    ] as const) {
      if (env[name] === undefined)
        ctx.addIssue({ code: 'custom', path: [name], message: 'required' });
    }
  });

/** Error messages name variables, never their values. */
export function loadSmokeConfig(env: Record<string, string | undefined>): SmokeConfig {
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  const result = EnvSchema.safeParse(present);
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
            appId: e.FIREBASE_IOS_APP_ID ?? '',
            projectId: e.GCP_PROJECT_ID ?? '',
            serviceAccount: e.SMOKE_SERVICE_ACCOUNT ?? '',
          }
        : null,
    maxSnapshotAgeSeconds: e.SMOKE_MAX_SNAPSHOT_AGE_SECONDS,
  };
}
