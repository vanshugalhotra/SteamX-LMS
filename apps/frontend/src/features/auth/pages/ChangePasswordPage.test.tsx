import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';

const { changePasswordApi, logoutApi } = vi.hoisted(() => ({
  changePasswordApi: vi.fn(),
  logoutApi: vi.fn(),
}));
vi.mock('../api/api', () => ({
  changePassword: changePasswordApi,
  logout: logoutApi,
  login: vi.fn(),
  fetchSession: vi.fn().mockResolvedValue(null),
}));

import { ChangePasswordPage } from './ChangePasswordPage';

function renderPage(session?: object) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  if (session) client.setQueryData(['auth', 'session'], session);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[{ pathname: PATHS.changePassword, state: { from: PATHS.admin.schools } }]}
      >
        <Routes>
          <Route path={PATHS.changePassword} element={<ChangePasswordPage />} />
          <Route path={PATHS.admin.schools} element={<div>Schools page</div>} />
          <Route path={PATHS.admin.dashboard} element={<div>Dashboard home</div>} />
          <Route path={PATHS.login} element={<div>Login</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fill(current: string, next: string, confirm: string) {
  const user = userEvent.setup();
  if (current) await user.type(screen.getByLabelText('Current password'), current);
  if (next) await user.type(screen.getByLabelText('New password'), next);
  if (confirm) await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Save new password' }));
}

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    changePasswordApi.mockReset();
    logoutApi.mockReset();
  });

  it('blocks submit when the confirmation does not match', async () => {
    renderPage();
    await fill('old-pass', 'New-pass-1', 'New-pass-2');

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(changePasswordApi).not.toHaveBeenCalled();
  });

  it('sends only current and new password, then goes home', async () => {
    changePasswordApi.mockResolvedValue({ mustChangePassword: false, roleKey: 'admin' });
    renderPage();
    await fill('old-pass', 'New-pass-1', 'New-pass-1');

    expect(await screen.findByText('Dashboard home')).toBeInTheDocument();
    expect(changePasswordApi).toHaveBeenCalledWith({
      currentPassword: 'old-pass',
      newPassword: 'New-pass-1',
    });
  });

  it('blocks a new password that misses a rule and shows which rule', async () => {
    renderPage();
    await fill('old-pass', 'lowercase-only1', 'lowercase-only1');

    expect(await screen.findByText('Password does not meet every rule below')).toBeInTheDocument();
    expect(screen.getByText('An uppercase letter')).toHaveTextContent('(not met)');
    expect(screen.getByText('A number')).toHaveTextContent('(met)');
    expect(changePasswordApi).not.toHaveBeenCalled();
  });

  it('lets a user who chose to change it go back, before or after saving', async () => {
    const profile = { mustChangePassword: false, roleKey: 'admin', name: 'Alex', steamxId: 'A1' };
    changePasswordApi.mockResolvedValue(profile);
    const user = userEvent.setup();

    const { unmount } = renderPage(profile);
    expect(screen.queryByText(/temporary password/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Schools page')).toBeInTheDocument();
    expect(logoutApi).not.toHaveBeenCalled();
    unmount();

    renderPage(profile);
    await fill('old-pass', 'New-pass-1', 'New-pass-1');
    expect(await screen.findByText('Schools page')).toBeInTheDocument();
  });
});
