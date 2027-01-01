import { afterEach, describe, expect, it } from 'vitest';
import { MutationObserver, onlineManager, type QueryKey } from '@tanstack/react-query';
import { ApiError } from './api-client';
import { queryClient } from './query-client';

describe('queryClient retry defaults', () => {
  it('does not retry 4xx responses and limits retries for other failures', () => {
    const retry = queryClient.getDefaultOptions().queries?.retry;
    expect(typeof retry).toBe('function');
    if (typeof retry !== 'function') throw new Error('Expected a query retry function.');

    expect(retry(0, new ApiError(429, 'Too many requests'))).toBe(false);
    expect(retry(0, new ApiError(404, 'Not found'))).toBe(false);
    expect(retry(0, new ApiError(500, 'Server error'))).toBe(true);
    expect(retry(2, new ApiError(500, 'Server error'))).toBe(false);
  });

  it('does not retry mutations', () => {
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false);
  });

  it('does not automatically refetch 429 queries on mount or reconnect', () => {
    const queryKey: QueryKey = ['rate-limit-refetch-test'];
    const query = queryClient.getQueryCache().build(queryClient, {
      queryKey,
      queryFn: (): Promise<unknown> => Promise.resolve('ok'),
    });
    query.setState({
      ...query.state,
      status: 'error',
      error: new ApiError(429, 'Too many requests'),
    });

    const queryDefaults = queryClient.getDefaultOptions().queries;
    const refetchOptions = [
      queryDefaults?.refetchOnMount,
      queryDefaults?.refetchOnReconnect,
      queryDefaults?.retryOnMount,
    ];

    try {
      for (const option of refetchOptions) {
        expect(typeof option).toBe('function');
        if (typeof option !== 'function') {
          throw new Error('Expected an automatic refetch predicate.');
        }
        expect(option(query)).toBe(false);
      }

      query.setState({
        ...query.state,
        error: new ApiError(500, 'Server error'),
      });
      for (const option of refetchOptions) {
        if (typeof option !== 'function') {
          throw new Error('Expected an automatic refetch predicate.');
        }
        expect(option(query)).toBe(true);
      }
    } finally {
      queryClient.removeQueries({ queryKey });
    }
  });
});

describe('queryClient while the browser is offline', () => {
  const offlineError = new ApiError(0, 'Network error');

  afterEach(() => {
    onlineManager.setOnline(true);
    queryClient.clear();
  });

  it('fails a load instead of waiting for the connection', async () => {
    onlineManager.setOnline(false);

    const load = queryClient.query({
      queryKey: ['offline-load'],
      queryFn: () => Promise.reject(offlineError),
      retry: false,
    });

    await expect(load).rejects.toBe(offlineError);
  });

  it('fails a save instead of sending it later', async () => {
    onlineManager.setOnline(false);
    const save = new MutationObserver(queryClient, {
      mutationFn: () => Promise.reject(offlineError),
    });

    await expect(save.mutate()).rejects.toBe(offlineError);
  });
});
