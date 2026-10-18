import { defaultSnapshotFilePath } from '@chidock/shared';
import { z } from 'zod';

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const optionalString = z.string().optional();

const EnvSchema = z
  .object({
    PORT: z.coerce.number().int().min(0).max(65535).default(8080),
    GCP_PROJECT_ID: optionalString,
    APP_CHECK_ENFORCED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    MAPS_PROVIDER: z.enum(['fake', 'apple']).default('fake'),
    SNAPSHOT_STORE: z.enum(['firestore', 'file']).default('firestore'),
    SNAPSHOT_FILE: z.string().default(() => defaultSnapshotFilePath()),
    APPLE_MAPS_TEAM_ID: optionalString,
    APPLE_MAPS_KEY_ID: optionalString,
    APPLE_MAPS_KEY_SECRET: optionalString,
    APP_VERSION: z.string().default('dev'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    K_SERVICE: optionalString,
  })
  .superRefine((env, ctx) => {
    const requireVar = (name: keyof typeof env): void => {
      if (env[name] === undefined)
        ctx.addIssue({ code: 'custom', path: [name], message: 'required' });
    };
    if (env.SNAPSHOT_STORE === 'firestore' || env.APP_CHECK_ENFORCED) requireVar('GCP_PROJECT_ID');
    if (env.MAPS_PROVIDER === 'apple') {
      requireVar('APPLE_MAPS_TEAM_ID');
      requireVar('APPLE_MAPS_KEY_ID');
      requireVar('APPLE_MAPS_KEY_SECRET');
    }
  });

export type ApiConfig = z.output<typeof EnvSchema>;

/** Error messages name variables, never their values. */
export function loadConfig(env: Record<string, string | undefined> = process.env): ApiConfig {
  // Deployment tooling may set a variable to an empty string to mean "unset".
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  if (present.K_SERVICE !== undefined && present.APP_CHECK_ENFORCED === 'false') {
    throw new ConfigError('App Check must be enforced on Cloud Run');
  }
  const result = EnvSchema.safeParse(present);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(`Invalid or missing configuration: ${names.join(', ')}`);
  }
  return result.data;
}
