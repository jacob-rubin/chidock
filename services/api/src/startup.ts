import type { AddressInfo } from 'node:net';

import type { DatabaseSettings } from '@chidock/shared/db';
import { Severity, log } from '@chidock/shared/log';

import {
  AllowAllAppCheckVerifier,
  FirebaseAppCheckVerifier,
  type AppCheckVerifier,
} from './appCheck.js';
import { ConfigError, loadConfig, loadDatabaseConfig, type ApiConfig } from './config.js';

export function loadStartupConfig():
  { config: ApiConfig; databaseSettings: DatabaseSettings } | undefined {
  try {
    return { config: loadConfig(), databaseSettings: loadDatabaseConfig() };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    log(Severity.Error, error.message, { event: 'config_invalid' });
    process.exitCode = 1;
    return undefined;
  }
}

export function appCheckVerifier(config: ApiConfig): AppCheckVerifier {
  return config.APP_CHECK_ENFORCED
    ? new FirebaseAppCheckVerifier(config.GCP_PROJECT_ID)
    : new AllowAllAppCheckVerifier();
}

/** PORT 0 is OS-assigned. address() is null or a pipe path otherwise, and typeof null is "object". */
export function listeningPort(address: string | AddressInfo | null, fallback: number): number {
  return typeof address === 'object' && address ? address.port : fallback;
}
