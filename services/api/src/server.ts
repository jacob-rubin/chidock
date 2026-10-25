import { Firestore } from '@google-cloud/firestore';

import { buildApp } from './app.js';
import { AllowAllAppCheckVerifier, FirebaseAppCheckVerifier } from './appCheck.js';
import { ConfigError, SnapshotStoreKind, loadConfig, type ApiConfig } from './config.js';
import { FileSnapshotStore } from './snapshot/fileStore.js';
import { Severity } from './logging.js';
import { FirestoreSnapshotStore } from './snapshot/firestoreStore.js';
import type { SnapshotStore } from './snapshot/store.js';

function logError(event: string, message: string): void {
  process.stdout.write(`${JSON.stringify({ severity: Severity.Error, event, message })}\n`);
}

function createSnapshotStore(config: ApiConfig): SnapshotStore {
  return config.SNAPSHOT_STORE === SnapshotStoreKind.File
    ? new FileSnapshotStore(config.SNAPSHOT_FILE)
    : new FirestoreSnapshotStore(new Firestore({ projectId: config.GCP_PROJECT_ID }));
}

async function main(): Promise<void> {
  let config: ApiConfig;
  try {
    config = loadConfig();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    logError('config_invalid', error.message);
    process.exitCode = 1;
    return;
  }

  const app = await buildApp({
    config,
    snapshotStore: createSnapshotStore(config),
    appCheck: config.APP_CHECK_ENFORCED
      ? new FirebaseAppCheckVerifier(config.GCP_PROJECT_ID)
      : new AllowAllAppCheckVerifier(),
  });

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
