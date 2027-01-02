import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setApiHandlers: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('./router', () => ({
  router: { navigate: mocks.navigate, state: { location: { pathname: '/', search: '' } } },
}));
vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  setApiHandlers: mocks.setApiHandlers,
}));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError } }));

import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { registerSessionHandlers } from './session-handlers';

it('sends only a required password change to its page and leaves other 403s to the screen', () => {
  registerSessionHandlers();
  const { onForbidden } = mocks.setApiHandlers.mock.lastCall?.[0] as {
    onForbidden: (error: ApiError) => void;
  };

  onForbidden(new ApiError(403, 'x', { code: 'PERMISSION_REQUIRED' }));
  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(mocks.toastError).not.toHaveBeenCalled();

  onForbidden(new ApiError(403, 'x', { code: 'PASSWORD_CHANGE_REQUIRED' }));
  expect(mocks.navigate).toHaveBeenCalledWith(PATHS.changePassword, { replace: true });
});

it('reloads into the maintenance page, but not for other 503s', () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { reload });
  registerSessionHandlers();
  const { onServiceUnavailable } = mocks.setApiHandlers.mock.lastCall?.[0] as {
    onServiceUnavailable: (error: ApiError) => void;
  };

  onServiceUnavailable(new ApiError(503, 'x', { code: 'DATABASE_UNAVAILABLE' }));
  expect(reload).not.toHaveBeenCalled();

  onServiceUnavailable(new ApiError(503, 'x', { code: 'MAINTENANCE' }));
  expect(reload).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});
