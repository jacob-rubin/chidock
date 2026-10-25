import type { FastifyInstance, FastifyServerOptions } from 'fastify';

import { LogLevel, type ApiConfig } from './config.js';

type LoggerOptions = Exclude<FastifyServerOptions['logger'], boolean | undefined>;

/** Cloud Logging severity names. */
export enum Severity {
  Default = 'DEFAULT',
  Debug = 'DEBUG',
  Info = 'INFO',
  Warning = 'WARNING',
  Error = 'ERROR',
  Critical = 'CRITICAL',
}

const SEVERITY: Record<string, Severity> = {
  [LogLevel.Trace]: Severity.Debug,
  [LogLevel.Debug]: Severity.Debug,
  [LogLevel.Info]: Severity.Info,
  [LogLevel.Warn]: Severity.Warning,
  [LogLevel.Error]: Severity.Error,
  [LogLevel.Fatal]: Severity.Critical,
};

/** Single-line JSON that Cloud Logging parses into severity, message, and time. */
export function loggerOptions(config: ApiConfig, stream?: NodeJS.WritableStream): LoggerOptions {
  return {
    level: config.LOG_LEVEL,
    messageKey: 'message',
    base: null,
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    formatters: { level: (label) => ({ severity: SEVERITY[label] ?? Severity.Default }) },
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
