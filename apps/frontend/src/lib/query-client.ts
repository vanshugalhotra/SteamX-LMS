import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client';

const MAX_RETRIES = 2;
/** The API's limits count over one minute. Used when a 429 doesn't say how long to wait. */
const DEFAULT_RATE_LIMIT_WAIT_SECONDS = 60;

/** After a 429, no automatic reload until the wait is over. Blocking longer would leave old data. */
function shouldRefetchQuery(query: { state: { error: unknown; errorUpdatedAt: number } }): boolean {
  const { error, errorUpdatedAt } = query.state;
  if (!(error instanceof ApiError && error.status === 429)) return true;
  const waitSeconds = error.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS;
  return Date.now() >= errorUpdatedAt + waitSeconds * 1000;
}

function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    const isClientError = error.status >= 400 && error.status < 500;
    if (isClientError) return false;
  }
  return failureCount < MAX_RETRIES;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnMount: shouldRefetchQuery,
      refetchOnReconnect: shouldRefetchQuery,
      retryOnMount: shouldRefetchQuery,
      retry: shouldRetry,
      // The default pauses while the browser is offline: a loader that never ends and no message.
      networkMode: 'always',
    },
    mutations: {
      retry: false,
      // The default holds a save while offline and sends it later, long after the user moved on.
      networkMode: 'always',
    },
  },
});
