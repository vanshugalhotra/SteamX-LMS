import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { env } from '@/lib/env';
import { PATHS } from '@/lib/paths';

const { loginApi } = vi.hoisted(() => ({ loginApi: vi.fn() }));
vi.mock('../api/api', () => ({
  login: loginApi,
  logout: vi.fn(),
  fetchSession: vi.fn(),
  changePassword: vi.fn(),
}));

import { LoginPage } from './LoginPage';

function renderLogin(state?: unknown, search = '') {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: PATHS.login, search, state }]}>
        <Routes>
          <Route path={PATHS.login} element={<LoginPage />} />
          <Route path={PATHS.admin.dashboard} element={<div>Dashboard home</div>} />
          <Route path={PATHS.teacher.dashboard} element={<div>Teacher dashboard</div>} />
          <Route path={PATHS.admin.schools} element={<div>Schools list</div>} />
          <Route path={PATHS.changePassword} element={<div>Change password screen</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillAndSubmit(steamxId: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('STEAMX ID'), steamxId);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('names the tab "Sign in"', () => {
    renderLogin();

    expect(document.title).toBe('Sign in · STEAMX LMS');
  });

  beforeEach(() => {
    loginApi.mockReset();
    env.VITE_MARKETING_URL = undefined;
  });

  it('signs in and goes to the home page', async () => {
    loginApi.mockResolvedValue({ mustChangePassword: false, roleKey: 'admin' });
    renderLogin();

    await fillAndSubmit('SCH-001', 'secret-pass');

    expect(await screen.findByText('Dashboard home')).toBeInTheDocument();
    expect(loginApi).toHaveBeenCalledWith(
      { steamxId: 'SCH-001', password: 'secret-pass' },
      expect.anything(),
    );
  });

  it.each([
    ['an app page', `${PATHS.admin.schools}?page=2`, 'Schools list'],
    ['another site', 'https://evil.example/steamx/admin', 'Dashboard home'],
  ])('after sign in, handles a link to %s in the URL', async (_name, from, screenText) => {
    loginApi.mockResolvedValue({ mustChangePassword: false, roleKey: 'admin' });
    renderLogin(undefined, `?${new URLSearchParams({ from }).toString()}`);

    await fillAndSubmit('SCH-001', 'secret-pass');

    expect(await screen.findByText(screenText)).toBeInTheDocument();
  });

  it('goes to change-password when the account requires it', async () => {
    loginApi.mockResolvedValue({ mustChangePassword: true });
    renderLogin();

    await fillAndSubmit('SCH-001', 'secret-pass');

    expect(await screen.findByText('Change password screen')).toBeInTheDocument();
  });

  it('shows the login-specific message on UNAUTHORIZED', async () => {
    loginApi.mockRejectedValue(new ApiError(401, 'Unauthorized', { code: 'UNAUTHORIZED' }));
    renderLogin();

    await fillAndSubmit('SCH-001', 'wrong');

    expect(await screen.findByText(/Check your STEAMX ID and password/)).toBeInTheDocument();
  });

  it('shows a 429 message inline and keeps sign-in disabled until Retry-After passes', async () => {
    loginApi.mockRejectedValue(
      new ApiError(429, 'Too many requests', { code: 'TOO_MANY_REQUESTS' }, 1),
    );
    renderLogin();

    await fillAndSubmit('SCH-001', 'secret-pass');

    expect(
      await screen.findByText('Too many requests. Please wait 1 second and try again.'),
    ).toBeInTheDocument();
    const submitButton = screen.getByRole('button', { name: /Sign in|Signing in/ });
    expect(submitButton).toBeDisabled();
    await waitFor(() => expect(submitButton).toBeEnabled(), { timeout: 2000 });
    expect(loginApi).toHaveBeenCalledTimes(1);
  });
});
