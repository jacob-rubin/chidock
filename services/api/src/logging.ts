import type { FastifyInstance, FastifyServerOptions } from 'fastify';

import type { ApiConfig } from './config.js';

type LoggerOptions = Exclude<FastifyServerOptions['logger'], boolean | undefined>;

const SEVERITY: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/** Single-line JSON that Cloud Logging parses into severity, message, and time. */
export function loggerOptions(config: ApiConfig, stream?: NodeJS.WritableStream): LoggerOptions {
  return {
    level: config.LOG_LEVEL,
    messageKey: 'message',
    base: null,
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    formatters: { level: (label) => ({ severity: SEVERITY[label] ?? 'DEFAULT' }) },
    ...(stream ? { stream } : {}),
  };
}

/** The only per-request log line. Never add the URL, query, params, headers, body, or IP. */
export function registerRequestLogging(app: FastifyInstance): void {
  app.addHook('onResponse', async (request, reply) => {
    request.log.info(
      {
        event: 'request',
        method: request.method,
        route: request.routeOptions.url ?? 'unmatched',
        statusCode: reply.statusCode,
        latencyMs: Math.round(reply.elapsedTime),
      },
      'request',
    );
  });
}
