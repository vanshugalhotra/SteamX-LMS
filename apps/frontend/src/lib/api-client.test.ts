import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, setApiHandlers } from './api-client';

const mockFetch = (res: Response) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res));

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setApiHandlers({});
  });

  it('throws ApiError when a 2xx body is not valid JSON', async () => {
    mockFetch(new Response('<html>proxy error</html>', { status: 200 }));
    await expect(apiFetch('/users')).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
      message: 'Invalid response from server.',
    });
  });

  it('still throws the HTTP error when an error body is not JSON', async () => {
    mockFetch(new Response('<html>bad gateway</html>', { status: 502 }));
    const error = await apiFetch('/users').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(502);
  });

  it('includes Retry-After on 429 errors', async () => {
    mockFetch(
      new Response(JSON.stringify({ code: 'TOO_MANY_REQUESTS' }), {
        status: 429,
        headers: { 'Retry-After': '8' },
      }),
    );

    const error = await apiFetch('/users', { skipAuthHandlers: true }).catch(
      (requestError: unknown) => requestError,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      retryAfterSeconds: 8,
    });
  });

  it('reports a 503 even for calls that skip the auth handlers, such as login', async () => {
    const onServiceUnavailable = vi.fn();
    setApiHandlers({ onServiceUnavailable });
    mockFetch(new Response('{}', { status: 503 }));
    await expect(apiFetch('/auth/login', { skipAuthHandlers: true })).rejects.toMatchObject({
      status: 503,
    });
    expect(onServiceUnavailable).toHaveBeenCalledOnce();
  });

  it('reports 401 and 403 to the global handlers unless the call opts out', async () => {
    const onUnauthorized = vi.fn();
    const onForbidden = vi.fn();
    setApiHandlers({ onUnauthorized, onForbidden });

    for (const status of [401, 403]) {
      mockFetch(new Response('{}', { status }));
      await expect(apiFetch('/users', { skipAuthHandlers: true })).rejects.toMatchObject({
        status,
      });
    }
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(onForbidden).not.toHaveBeenCalled();

    for (const status of [401, 403]) {
      mockFetch(new Response('{}', { status }));
      await expect(apiFetch('/users')).rejects.toMatchObject({ status });
    }
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(onForbidden).toHaveBeenCalledOnce();
  });
});
