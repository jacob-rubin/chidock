/** Static failure codes; the safe reporter prints only these, never error text. */
export enum FailureCode {
  ConfigInvalid = 'CONFIG_INVALID',
  RequestTimeout = 'REQUEST_TIMEOUT',
  RequestFailed = 'REQUEST_FAILED',
  UnexpectedStatus = 'UNEXPECTED_STATUS',
  UnexpectedErrorCode = 'UNEXPECTED_ERROR_CODE',
  InvalidBody = 'INVALID_BODY',
  VersionMismatch = 'VERSION_MISMATCH',
  SnapshotMissing = 'SNAPSHOT_MISSING',
  SnapshotStale = 'SNAPSHOT_STALE',
  HistoryMissing = 'HISTORY_MISSING',
  SnapshotChanged = 'SNAPSHOT_CHANGED',
  CountMismatch = 'COUNT_MISMATCH',
  UnexpectedOutcome = 'UNEXPECTED_OUTCOME',
  TokenMintFailed = 'TOKEN_MINT_FAILED',
  FirestoreReadFailed = 'FIRESTORE_READ_FAILED',
  SetupFailed = 'SETUP_FAILED',
  NotRun = 'NOT_RUN',
}

const FAILURE_CODES = new Set<string>(Object.values(FailureCode));

export function isFailureCode(value: unknown): value is FailureCode {
  return typeof value === 'string' && FAILURE_CODES.has(value);
}

export const E2E_FAILURE_NAME = 'E2eFailure';

/** The message is the code itself, so no request or response data can travel with the error. */
export class E2eFailure extends Error {
  override name = E2E_FAILURE_NAME;

  constructor(readonly code: FailureCode) {
    super(code);
  }
}

export function ensure(condition: unknown, code: FailureCode): asserts condition {
  if (!condition) throw new E2eFailure(code);
}
