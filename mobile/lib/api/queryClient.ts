import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { ApiFailure, ApiFailureKind, isRetryable } from './errors';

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

/** Lets TanStack Query refetch stale queries when the app returns to the foreground. */
export function watchAppFocus(): () => void {
  const subscription = AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
  return () => subscription.remove();
}
