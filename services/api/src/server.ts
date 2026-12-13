import { createPool, type DatabaseSettings } from '@chidock/shared/db';

import { buildApp } from './app.js';
import { AllowAllAppCheckVerifier, FirebaseAppCheckVerifier } from './appCheck.js';
import { ConfigError, loadConfig, loadDatabaseConfig, type ApiConfig } from './config.js';
import { Severity } from './logging.js';
import { PostgresStationRepository } from './stations/repository.js';

function logError(event: string, message: string): void {
  process.stdout.write(`${JSON.stringify({ severity: Severity.Error, event, message })}\n`);
}

async function main(): Promise<void> {
  let config: ApiConfig;
  let databaseSettings: DatabaseSettings;
  try {
    config = loadConfig();
    databaseSettings = loadDatabaseConfig();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    logError('config_invalid', error.message);
    process.exitCode = 1;
    return;
  }

  const database = await createPool(databaseSettings, { max: 3 });
  const app = await buildApp({
    config,
    stationRepository: new PostgresStationRepository(database.pool),
    appCheck: config.APP_CHECK_ENFORCED
      ? new FirebaseAppCheckVerifier(config.GCP_PROJECT_ID)
      : new AllowAllAppCheckVerifier(),
  });
  app.addHook('onClose', async () => database.close());

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      app.log.info({ event: 'server_stopping', signal }, 'Shutting down');
      app.close().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    });
  }

  await app.listen({ host: '0.0.0.0', port: config.PORT });
  const address = app.server.address();
  const port = typeof address === 'object' && address ? address.port : config.PORT;
  app.log.info({ event: 'server_started', port, version: config.APP_VERSION }, 'Server listening');
}

main().catch((error: unknown) => {
  logError(
    'startup_failed',
    error instanceof Error ? `${error.name}: ${error.message}` : 'unknown',
  );
  process.exit(1);
});
