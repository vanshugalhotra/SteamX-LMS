import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { env } from '@/lib/env';
import { PATHS } from '@/lib/paths';
import { SESSION_EXPIRED } from '../model/redirects';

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
  await user.type(screen.getByLabelText('SteamX ID'), steamxId);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    loginApi.mockReset();
    env.VITE_MARKETING_URL = undefined;
  });

  it('does not call the API when the form is empty', async () => {
    renderLogin();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign in' }));

    // Wait for validation to settle, then make sure nothing was sent.
    await waitFor(() => {
      expect(screen.getByLabelText('SteamX ID')).toHaveAttribute('aria-invalid', 'true');
    });
    expect(loginApi).not.toHaveBeenCalled();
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

  it('sends a teacher to the dashboard after sign in', async () => {
    loginApi.mockResolvedValue({ mustChangePassword: false, roleKey: 'teacher' });
    renderLogin();

    await fillAndSubmit('TCH-001', 'secret-pass');

    expect(await screen.findByText('Teacher dashboard')).toBeInTheDocument();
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

    expect(await screen.findByText(/Check your SteamX ID and password/)).toBeInTheDocument();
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

  it('shows the network message when the request fails to connect', async () => {
    loginApi.mockRejectedValue(new ApiError(0, 'Network error'));
    renderLogin();

    await fillAndSubmit('SCH-001', 'secret-pass');

    expect(
      await screen.findByText(
        "We can't reach the server. Check your internet connection and try again.",
      ),
    ).toBeInTheDocument();
  });

  it('shows the session-expired notice when redirected with that reason', () => {
    renderLogin({ reason: SESSION_EXPIRED });
    expect(screen.getByText('Your session has expired. Please sign in again.')).toBeInTheDocument();
  });

  it('does not show the notice on a normal visit', () => {
    renderLogin();
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
  });

  it('shows a link back to the configured marketing site', () => {
    env.VITE_MARKETING_URL = 'https://thesteamx.com';
    renderLogin();

    expect(screen.getByRole('link', { name: 'Back to website' })).toHaveAttribute(
      'href',
      'https://thesteamx.com',
    );
  });

  it('hides the marketing link when no URL is configured', () => {
    env.VITE_MARKETING_URL = '';
    renderLogin();

    expect(screen.queryByRole('link', { name: 'Back to website' })).not.toBeInTheDocument();
  });
});
