export type RefreshReason =
  | 'INVALID_CONFIG'
  | 'HTTP_STATUS'
  | 'NETWORK'
  | 'INVALID_JSON'
  | 'INVALID_SHAPE'
  | 'EMPTY_SNAPSHOT'
  | 'TOO_FEW_MATCHED'
  | 'SNAPSHOT_TOO_LARGE'
  | 'WRITE_FAILED';

export type FeedName = 'station_information' | 'station_status';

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
