import { createServer, type Server } from 'node:http';

import { Severity, createLogger } from './log.js';
import { isEntryPoint } from './main.js';
import { refreshOnce, type RefreshDeps } from './refresh.js';

export const REFRESH_PATH = '/refresh';

export function createRefreshServer(deps: RefreshDeps = {}): Server {
  return createServer(async (request, response) => {
    const pathName = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    if (pathName !== REFRESH_PATH) {
      response.writeHead(404);
      response.end();
      return;
    }
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' });
      response.end();
      return;
    }
    const succeeded = await refreshOnce(deps);
    response.writeHead(succeeded ? 204 : 500);
    response.end();
  });
}

export async function startServer(env: NodeJS.ProcessEnv = process.env): Promise<Server> {
  const port = Number(env.PORT ?? 8080);
  const server = createRefreshServer({ env });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.off('error', reject);
      resolve();
    });
  });
  createLogger()(Severity.Info, 'refresh server listening', {
    event: 'server_started',
    port,
  });
  const shutdown = () => {
    server.close();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return server;
}

if (isEntryPoint(import.meta.url, process.argv[1])) {
  await startServer();
}
