import { ApiErrorCode } from './types';

export enum ApiFailureKind {
  Offline = 'offline',
  Timeout = 'timeout',
  RateLimited = 'rate_limited',
  AppCheck = 'app_check',
  NotFound = 'not_found',
  Validation = 'validation',
  NoUsableStation = 'no_usable_station',
  Unavailable = 'unavailable',
}

const kindLabels: Record<ApiFailureKind, string> = {
  [ApiFailureKind.Offline]: 'API offline',
  [ApiFailureKind.Timeout]: 'API timeout',
  [ApiFailureKind.RateLimited]: 'API rate limited',
  [ApiFailureKind.AppCheck]: 'API App Check failed',
  [ApiFailureKind.NotFound]: 'API not found',
  [ApiFailureKind.Validation]: 'API rejected the request',
  [ApiFailureKind.NoUsableStation]: 'API found no usable station',
  [ApiFailureKind.Unavailable]: 'API unavailable',
};

const retryableKinds = new Set([
  ApiFailureKind.Offline,
  ApiFailureKind.Timeout,
  ApiFailureKind.RateLimited,
  ApiFailureKind.Unavailable,
]);

/** Carries no URL, query value, server message, or cause, so it is safe to print. */
export class ApiFailure extends Error {
  constructor(
    readonly kind: ApiFailureKind,
    readonly status: number | null,
    readonly code: ApiErrorCode | null,
  ) {
    super(status === null ? kindLabels[kind] : `${kindLabels[kind]} (${status})`);
    this.name = 'ApiFailure';
  }
}

export class RequestTimeoutError extends Error {
  constructor() {
    super('Request timed out');
    this.name = 'RequestTimeoutError';
  }
}

export class AppCheckTokenError extends Error {
  constructor() {
    super('Could not get an App Check token');
    this.name = 'AppCheckTokenError';
  }
}

export type ApiFailureInput = { status: number; body: unknown } | { thrown: unknown };

function errorCode(body: unknown): ApiErrorCode | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return null;
  }
  const { error } = body;
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }
  return Object.values(ApiErrorCode).find((code) => code === error.code) ?? null;
}

function thrownKind(thrown: unknown): ApiFailureKind {
  if (thrown instanceof RequestTimeoutError) {
    return ApiFailureKind.Timeout;
  }
  if (thrown instanceof AppCheckTokenError) {
    return ApiFailureKind.AppCheck;
  }
  // fetch rejects with a TypeError when the network is unreachable.
  if (thrown instanceof TypeError) {
    return ApiFailureKind.Offline;
  }
  return ApiFailureKind.Unavailable;
}

function statusKind(status: number, code: ApiErrorCode | null): ApiFailureKind {
  if (
    status === 401 ||
    code === ApiErrorCode.AppCheckRequired ||
    code === ApiErrorCode.AppCheckInvalid
  ) {
    return ApiFailureKind.AppCheck;
  }
  switch (status) {
    case 429:
      return ApiFailureKind.RateLimited;
    case 404:
      return ApiFailureKind.NotFound;
    case 400:
      return ApiFailureKind.Validation;
    case 503:
      return code === ApiErrorCode.NoUsableStation
        ? ApiFailureKind.NoUsableStation
        : ApiFailureKind.Unavailable;
    default:
      return ApiFailureKind.Unavailable;
  }
}

export function toApiFailure(input: ApiFailureInput): ApiFailure {
  if ('thrown' in input) {
    if (input.thrown instanceof ApiFailure) {
      return input.thrown;
    }
    return new ApiFailure(thrownKind(input.thrown), null, null);
  }
  const code = errorCode(input.body);
  return new ApiFailure(statusKind(input.status, code), input.status, code);
}

export function isRetryable(kind: ApiFailureKind): boolean {
  return retryableKinds.has(kind);
}
