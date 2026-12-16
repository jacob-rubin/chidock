export enum Severity {
  Info = 'INFO',
  Error = 'ERROR',
}

/** One JSON line; Cloud Logging reads severity and message from it. */
export function log(severity: Severity, message: string, fields: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ severity, message, ...fields })}\n`);
}
