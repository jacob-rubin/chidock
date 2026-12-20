import { QueryClient } from '@tanstack/react-query';
import { ApiFailure, ApiFailureKind, isRetryable } from '@/services/api/errors';

const MAX_RETRIES = 2;
const STALE_TIME_MS = 30_000;

function shouldRetry(failureCount: number, error: unknown): boolean {
  // Retrying a 429 right away only extends the rate limit.
  return (
    failureCount < MAX_RETRIES &&
    error instanceof ApiFailure &&
    error.kind !== ApiFailureKind.RateLimited &&
    isRetryable(error.kind)
  );
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: STALE_TIME_MS,
        refetchOnReconnect: true,
      },
    },
  });
}
