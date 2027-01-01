import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client';

const MAX_RETRIES = 2;

function shouldRefetchQuery(query: { state: { error: unknown } }): boolean {
  const error = query.state.error;
  return !(error instanceof ApiError && error.status === 429);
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
