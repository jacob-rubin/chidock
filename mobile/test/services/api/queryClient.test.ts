import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { createQueryClient } from '@/services/api/queryClient';

type RetryFn = (failureCount: number, error: unknown) => boolean;

function failure(kind: ApiFailureKind): ApiFailure {
  return new ApiFailure(kind, null, null);
}

const defaults = () => createQueryClient().getDefaultOptions().queries ?? {};

test('retries retryable failures at most twice', () => {
  const retry = defaults().retry as RetryFn;

  for (const kind of [ApiFailureKind.Offline, ApiFailureKind.Timeout, ApiFailureKind.Unavailable]) {
    expect([0, 1, 2].map((count) => retry(count, failure(kind)))).toEqual([true, true, false]);
  }
});

test('never retries rate limits, App Check, or request errors', () => {
  const retry = defaults().retry as RetryFn;

  for (const kind of [
    ApiFailureKind.RateLimited,
    ApiFailureKind.AppCheck,
    ApiFailureKind.NotFound,
    ApiFailureKind.Validation,
    ApiFailureKind.NoUsableStation,
  ]) {
    expect(retry(0, failure(kind))).toBe(false);
  }
  expect(retry(0, new Error('not an API failure'))).toBe(false);
});

test('treats data as fresh for 30 seconds and refetches on reconnect', () => {
  expect(defaults()).toMatchObject({ staleTime: 30_000, refetchOnReconnect: true });
});
