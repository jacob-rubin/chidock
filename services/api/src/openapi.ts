import { buildApp } from './app.js';
import { AllowAllAppCheckVerifier } from './appCheck.js';
import { LogLevel, loadConfig } from './config.js';

/** Built from fixed inputs so the output never depends on the caller's environment. */
export async function renderOpenApi(): Promise<string> {
  const config = loadConfig({
    APP_CHECK_ENFORCED: 'false',
    LOG_LEVEL: LogLevel.Silent,
  });
  const unused = () => Promise.reject(new Error('OpenAPI does not read stations'));
  const app = await buildApp({
    config,
    stationRepository: { read: unused, nearby: unused, byId: unused },
    appCheck: new AllowAllAppCheckVerifier(),
  });
  try {
    await app.ready();
    return `${JSON.stringify(app.swagger(), null, 2)}\n`;
  } finally {
    await app.close();
  }
}
