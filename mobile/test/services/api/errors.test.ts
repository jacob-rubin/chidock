import {
  ApiFailure,
  ApiFailureKind,
  AppCheckTokenError,
  RequestTimeoutError,
  isRetryable,
  toApiFailure,
} from '@/services/api/errors';
import { ApiErrorCode } from '@/services/api/types';

function errorBody(code: string, message = 'details') {
  return { error: { code, message } };
}

describe('toApiFailure', () => {
  test.each([
    ['a fetch TypeError', new TypeError('Network request failed'), ApiFailureKind.Offline],
    ['the timeout abort', new RequestTimeoutError(), ApiFailureKind.Timeout],
    ['a token failure', new AppCheckTokenError(), ApiFailureKind.AppCheck],
    [
      'an unreadable success body',
      new SyntaxError('Unexpected token <'),
      ApiFailureKind.Unavailable,
    ],
  ])('maps %s', (_name, thrown, kind) => {
    const failure = toApiFailure({ thrown });
    expect(failure).toBeInstanceOf(ApiFailure);
    expect(failure.kind).toBe(kind);
    expect(failure.status).toBeNull();
    expect(failure.code).toBeNull();
  });

  test('returns an ApiFailure unchanged', () => {
    const failure = new ApiFailure(ApiFailureKind.RateLimited, 429, ApiErrorCode.RateLimited);
    expect(toApiFailure({ thrown: failure })).toBe(failure);
  });

  test.each([
    [401, errorBody('APP_CHECK_REQUIRED'), ApiFailureKind.AppCheck, ApiErrorCode.AppCheckRequired],
    [401, errorBody('APP_CHECK_INVALID'), ApiFailureKind.AppCheck, ApiErrorCode.AppCheckInvalid],
    [401, 'Unauthorized', ApiFailureKind.AppCheck, null],
    [403, errorBody('APP_CHECK_INVALID'), ApiFailureKind.AppCheck, ApiErrorCode.AppCheckInvalid],
    [429, errorBody('RATE_LIMITED'), ApiFailureKind.RateLimited, ApiErrorCode.RateLimited],
    [404, errorBody('STATION_NOT_FOUND'), ApiFailureKind.NotFound, ApiErrorCode.StationNotFound],
    [404, errorBody('NOT_FOUND'), ApiFailureKind.NotFound, ApiErrorCode.NotFound],
    [400, errorBody('VALIDATION_ERROR'), ApiFailureKind.Validation, ApiErrorCode.ValidationError],
    [
      503,
      errorBody('NO_USABLE_STATION'),
      ApiFailureKind.NoUsableStation,
      ApiErrorCode.NoUsableStation,
    ],
    [
      503,
      errorBody('SNAPSHOT_UNAVAILABLE'),
      ApiFailureKind.Unavailable,
      ApiErrorCode.SnapshotUnavailable,
    ],
    [
      502,
      errorBody('MAPS_UPSTREAM_ERROR'),
      ApiFailureKind.Unavailable,
      ApiErrorCode.MapsUpstreamError,
    ],
    [500, errorBody('INTERNAL_ERROR'), ApiFailureKind.Unavailable, ApiErrorCode.InternalError],
    [500, '<html>Bad gateway</html>', ApiFailureKind.Unavailable, null],
    [500, errorBody('SOMETHING_NEW'), ApiFailureKind.Unavailable, null],
    [418, undefined, ApiFailureKind.Unavailable, null],
  ])('maps status %i with body %j', (status, body, kind, code) => {
    const failure = toApiFailure({ status, body });
    expect(failure.kind).toBe(kind);
    expect(failure.status).toBe(status);
    expect(failure.code).toBe(code);
  });

  test('the message names only the kind and status', () => {
    expect(toApiFailure({ status: 502, body: errorBody('MAPS_UPSTREAM_ERROR') }).message).toBe(
      'API unavailable (502)',
    );
    expect(toApiFailure({ thrown: new TypeError('Network request failed') }).message).toBe(
      'API offline',
    );
  });

  test('never carries the server message, the thrown error, or a URL', () => {
    const fromBody = toApiFailure({
      status: 400,
      body: errorBody('VALIDATION_ERROR', 'to must be lat,lng; got 41.88412,-87.62921'),
    });
    const fromThrown = toApiFailure({
      thrown: new TypeError(
        'Failed to fetch https://api.example.test/v1/trip?from=41.88412,-87.62921',
      ),
    });

    for (const failure of [fromBody, fromThrown]) {
      const serialized = [
        failure.message,
        failure.stack ?? '',
        JSON.stringify(failure),
        String(failure.cause ?? ''),
      ].join('\n');
      expect(serialized).not.toMatch(/41\.88412|87\.62921|https?:|example\.test/);
    }
  });
});

describe('isRetryable', () => {
  test.each([
    [ApiFailureKind.Offline, true],
    [ApiFailureKind.Timeout, true],
    [ApiFailureKind.RateLimited, true],
    [ApiFailureKind.Unavailable, true],
    [ApiFailureKind.AppCheck, false],
    [ApiFailureKind.NotFound, false],
    [ApiFailureKind.Validation, false],
    [ApiFailureKind.NoUsableStation, false],
  ])('%s is retryable: %s', (kind, expected) => {
    expect(isRetryable(kind)).toBe(expected);
  });
});
