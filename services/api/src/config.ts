import { loadDatabaseSettings, type DatabaseSettings } from '@chidock/shared/db';
import { z } from 'zod';

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export enum MapsProviderKind {
  Fake = 'fake',
  Apple = 'apple',
}

/** Pino level names. */
export enum LogLevel {
  Fatal = 'fatal',
  Error = 'error',
  Warn = 'warn',
  Info = 'info',
  Debug = 'debug',
  Trace = 'trace',
  Silent = 'silent',
}

const optionalString = z.string().optional();

const BaseEnv = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(8080),
  APP_VERSION: z.string().default('dev'),
  LOG_LEVEL: z.enum(LogLevel).default(LogLevel.Info),
  K_SERVICE: optionalString,
});

const AppCheckEnv = z.discriminatedUnion('APP_CHECK_ENFORCED', [
  z.object({
    APP_CHECK_ENFORCED: z.literal('true').transform(() => true as const),
    GCP_PROJECT_ID: z.string(),
  }),
  z.object({
    APP_CHECK_ENFORCED: z.literal('false').transform(() => false as const),
    GCP_PROJECT_ID: optionalString,
  }),
]);

const MapsEnv = z.discriminatedUnion('MAPS_PROVIDER', [
  z.object({ MAPS_PROVIDER: z.literal(MapsProviderKind.Fake) }),
  z.object({
    MAPS_PROVIDER: z.literal(MapsProviderKind.Apple),
    APPLE_MAPS_TEAM_ID: z.string(),
    APPLE_MAPS_KEY_ID: z.string(),
    APPLE_MAPS_KEY_SECRET: z.string(),
  }),
]);

// Defaults for the two switches are filled in first so each union can pick its variant.
const EnvSchema = z.preprocess(
  (env) => ({
    APP_CHECK_ENFORCED: 'true',
    MAPS_PROVIDER: MapsProviderKind.Fake,
    ...(env as Record<string, string>),
  }),
  BaseEnv.and(AppCheckEnv).and(MapsEnv),
);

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

export function loadDatabaseConfig(
  env: Record<string, string | undefined> = process.env,
): DatabaseSettings {
  try {
    return loadDatabaseSettings(env);
  } catch (error) {
    throw new ConfigError(error instanceof Error ? error.message : 'Invalid database settings', {
      cause: error,
    });
  }
}
