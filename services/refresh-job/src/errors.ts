export enum RefreshReason {
  InvalidConfig = 'INVALID_CONFIG',
  HttpStatus = 'HTTP_STATUS',
  Network = 'NETWORK',
  InvalidJson = 'INVALID_JSON',
  InvalidShape = 'INVALID_SHAPE',
  EmptySnapshot = 'EMPTY_SNAPSHOT',
  TooFewMatched = 'TOO_FEW_MATCHED',
  SnapshotTooLarge = 'SNAPSHOT_TOO_LARGE',
  WriteFailed = 'WRITE_FAILED',
}

export enum FeedName {
  StationInformation = 'station_information',
  StationStatus = 'station_status',
}

export interface RefreshErrorOptions extends ErrorOptions {
  feed?: FeedName;
  httpStatus?: number;
}

export class RefreshError extends Error {
  readonly reason: RefreshReason;
  readonly feed: FeedName | undefined;
  readonly httpStatus: number | undefined;

  constructor(reason: RefreshReason, message: string, options: RefreshErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'RefreshError';
    this.reason = reason;
    this.feed = options.feed;
    this.httpStatus = options.httpStatus;
  }
}
