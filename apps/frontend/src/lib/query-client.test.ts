import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('refetches a query that failed for another reason', () => {
    const queryKey: QueryKey = ['server-error-test'];
    const query = queryClient.getQueryCache().build(queryClient, {
      queryKey,
      queryFn: (): Promise<unknown> => Promise.resolve('ok'),
    });
    query.setState({
      ...query.state,
      status: 'error',
      error: new ApiError(500, 'Server error'),
      errorUpdatedAt: Date.now(),
    });
    const queries = queryClient.getDefaultOptions().queries;
    for (const option of [
      queries?.refetchOnMount,
      queries?.refetchOnReconnect,
      queries?.retryOnMount,
    ]) {
      if (typeof option !== 'function') throw new Error('Expected a refetch predicate.');
      expect(option(query)).toBe(true);
    }
    queryClient.removeQueries({ queryKey });
  });

  it.each([
    ['the time the server gave', 8],
    ['a minute when it gave none', undefined],
  ])('refetches a 429 query on mount and reconnect only after %s', (_name, retryAfter) => {
    const queries = queryClient.getDefaultOptions().queries;
    const waitMs = (retryAfter ?? 60) * 1000;
    const queryKey: QueryKey = ['rate-limit-wait-test'];
    const query = queryClient.getQueryCache().build(queryClient, {
      queryKey,
      queryFn: (): Promise<unknown> => Promise.resolve('ok'),
    });
    const failedAt = Date.now();
    query.setState({
      ...query.state,
      status: 'error',
      error: new ApiError(429, 'Too many requests', undefined, retryAfter),
      errorUpdatedAt: failedAt,
    });
    vi.useFakeTimers();
    try {
      for (const option of [
        queries?.refetchOnMount,
        queries?.refetchOnReconnect,
        queries?.retryOnMount,
      ]) {
        if (typeof option !== 'function') throw new Error('Expected a refetch predicate.');
        vi.setSystemTime(failedAt + waitMs - 1);
        expect(option(query)).toBe(false);
        vi.setSystemTime(failedAt + waitMs);
        expect(option(query)).toBe(true);
      }
    } finally {
      vi.useRealTimers();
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
