import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: mocks.error } }));

import { ApiError } from './api-client';
import { toastError } from './toast-error';

interface ToastOptions {
  duration?: number;
  description?: string;
  action?: { onClick: () => void };
}

const lastOptions = () => mocks.error.mock.lastCall?.[1] as ToastOptions;

describe('toastError', () => {
  beforeEach(() => {
    mocks.error.mockReset();
  });

  it('keeps an unexpected error on screen long enough to copy its reference', () => {
    toastError(new ApiError(500, 'x', { code: 'INTERNAL_ERROR', requestId: 'req-1' }));

    expect(lastOptions().description).toBe('Reference: req-1');
    expect(lastOptions().duration).toBeGreaterThanOrEqual(10_000);
  });

  it('shows no reference for an expected error', () => {
    toastError(new ApiError(409, 'x', { code: 'EMAIL_TAKEN', requestId: 'req-1' }));

    expect(lastOptions().description).toBeUndefined();
    expect(lastOptions().action).toBeUndefined();
  });

  it('gives the reference to note down when copying is blocked', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    toastError(new ApiError(500, 'x', { requestId: 'req-1' }));
    lastOptions().action?.onClick();

    await vi.waitFor(() => {
      expect(mocks.error).toHaveBeenLastCalledWith(expect.stringContaining('Note it down: req-1'), {
        duration: 15_000,
      });
    });
    vi.unstubAllGlobals();
  });
});
