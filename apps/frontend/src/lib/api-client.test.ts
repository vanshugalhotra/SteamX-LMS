import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, setApiHandlers } from './api-client';

const mockFetch = (res: Response) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res));

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setApiHandlers({});
  });

  it('returns parsed JSON for a 2xx response', async () => {
    mockFetch(new Response(JSON.stringify({ items: [] }), { status: 200 }));
    expect(await apiFetch('/users')).toEqual({ items: [] });
  });

  it('returns null for 204', async () => {
    mockFetch(new Response(null, { status: 204 }));
    expect(await apiFetch('/logout')).toBeNull();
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

  it('includes Retry-After on 429 errors and invokes the global rate-limit handler', async () => {
    const onRateLimited = vi.fn();
    setApiHandlers({ onRateLimited });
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
    expect(onRateLimited).toHaveBeenCalledTimes(1);
    expect(onRateLimited).toHaveBeenCalledWith(error);
  });

  it('can handle a 403 locally without suppressing global unauthorized handling', async () => {
    const onForbidden = vi.fn();
    const onUnauthorized = vi.fn();
    setApiHandlers({ onForbidden, onUnauthorized });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 'SCHOOL_PURGE_PERMISSION_REQUIRED' }), {
            status: 403,
          }),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 'UNAUTHORIZED' }), { status: 401 }),
        ),
    );

    await expect(
      apiFetch('/schools/school-1/purge', { skipForbiddenHandler: true }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      apiFetch('/schools/school-1/purge', { skipForbiddenHandler: true }),
    ).rejects.toMatchObject({
      status: 401,
    });

    expect(onForbidden).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});
