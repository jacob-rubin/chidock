export enum Severity {
  Default = 'DEFAULT',
  Debug = 'DEBUG',
  Info = 'INFO',
  Warning = 'WARNING',
  Error = 'ERROR',
  Critical = 'CRITICAL',
}

export function log(severity: Severity, message: string, fields: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ severity, message, ...fields })}\n`);
}
