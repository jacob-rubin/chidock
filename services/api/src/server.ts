import { createPool } from '@chidock/shared/db';
import { Severity, log } from '@chidock/shared/log';

import { buildApp } from './app.js';
import { appCheckVerifier, listeningPort, loadStartupConfig } from './startup.js';
import { createDeferredStationRepository } from './stations/deferredRepository.js';

async function main(): Promise<void> {
  const startup = loadStartupConfig();
  if (!startup) return;
  const { config, databaseSettings } = startup;

  const stationRepository = createDeferredStationRepository(() =>
    createPool(databaseSettings, { max: 3 }),
  );
  const app = await buildApp({
    config,
    stationRepository,
    appCheck: appCheckVerifier(config),
  });
  app.addHook('onClose', async () => stationRepository.close());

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
  const port = listeningPort(app.server.address(), config.PORT);
  app.log.info({ event: 'server_started', port, version: config.APP_VERSION }, 'Server listening');
}

main().catch((error: unknown) => {
  log(Severity.Error, error instanceof Error ? `${error.name}: ${error.message}` : 'unknown', {
    event: 'startup_failed',
  });
  process.exit(1);
});
