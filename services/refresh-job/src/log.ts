export enum Severity {
  Info = 'INFO',
  Warning = 'WARNING',
  Error = 'ERROR',
}

export interface LineSink {
  write(chunk: string): unknown;
}

export type Logger = (
  severity: Severity,
  message: string,
  fields?: Record<string, unknown>,
) => void;

/** One JSON line per entry; Cloud Logging parses `severity` and `message` from it. */
export function createLogger(sink: LineSink = process.stdout): Logger {
  return (severity, message, fields = {}) => {
    sink.write(`${JSON.stringify({ severity, message, ...fields })}\n`);
  };
}

export const log: Logger = (severity, message, fields) =>
  createLogger(process.stdout)(severity, message, fields);
