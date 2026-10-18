import { buildApp } from './app.js';
import { AllowAllAppCheckVerifier } from './appCheck.js';
import { loadConfig } from './config.js';

/** Built from fixed inputs so the output never depends on the caller's environment. */
export async function renderOpenApi(): Promise<string> {
  const config = loadConfig({
    SNAPSHOT_STORE: 'file',
    APP_CHECK_ENFORCED: 'false',
    LOG_LEVEL: 'silent',
  });
  const app = await buildApp({
    config,
    snapshotStore: { getLatest: () => Promise.resolve(null) },
    appCheck: new AllowAllAppCheckVerifier(),
  });
  try {
    await app.ready();
    return `${JSON.stringify(app.swagger(), null, 2)}\n`;
  } finally {
    await app.close();
  }
}
