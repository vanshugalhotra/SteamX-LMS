import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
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

  it('requires all three fields', async () => {
    renderPage();
    await fill('', '', '');

    expect(await screen.findByText('Enter your current password')).toBeInTheDocument();
    expect(screen.getByText('Enter a password')).toBeInTheDocument();
    expect(screen.getByText('Confirm your new password')).toBeInTheDocument();
    expect(changePasswordApi).not.toHaveBeenCalled();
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

  it('lists every violated password rule', async () => {
    changePasswordApi.mockRejectedValue(
      new ApiError(400, 'bad', {
        code: 'PASSWORD_POLICY',
        details: ['PASSWORD_LENGTH', 'PASSWORD_COMMON'],
      }),
    );
    renderPage();
    await fill('old-pass', 'Valid-pass1', 'Valid-pass1');

    expect(
      await screen.findByText('Password must be between 8 and 100 characters.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password is too common.')).toBeInTheDocument();
  });

  it('blocks a new password that misses a rule and shows which rule', async () => {
    renderPage();
    await fill('old-pass', 'lowercase-only1', 'lowercase-only1');

    expect(await screen.findByText('Password does not meet every rule below')).toBeInTheDocument();
    expect(screen.getByText('An uppercase letter')).toHaveTextContent('(not met)');
    expect(screen.getByText('A number')).toHaveTextContent('(met)');
    expect(changePasswordApi).not.toHaveBeenCalled();
  });

  it('shows a single message for a wrong current password', async () => {
    changePasswordApi.mockRejectedValue(
      new ApiError(400, 'bad', { code: 'INVALID_CURRENT_PASSWORD' }),
    );
    renderPage();
    await fill('wrong', 'New-pass-1', 'New-pass-1');

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
  });

  it('shows no error on 401 (the global handler redirects to login)', async () => {
    changePasswordApi.mockRejectedValue(new ApiError(401, 'expired', { code: 'UNAUTHORIZED' }));
    renderPage();
    await fill('old-pass', 'New-pass-1', 'New-pass-1');

    await vi.waitFor(() => {
      expect(changePasswordApi).toHaveBeenCalled();
    });
    expect(screen.queryByText(/session has expired/i)).not.toBeInTheDocument();
  });

  it('renders a sign out button', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('calls logout when sign out button is clicked', async () => {
    logoutApi.mockResolvedValue(null);
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logoutApi).toHaveBeenCalled();
  });

  it('disables both buttons while signing out', async () => {
    // Using a function that never resolves to simulate async loading state
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    logoutApi.mockImplementation(() => new Promise(() => {}));
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByRole('button', { name: /Save new password/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Signing out/i })).toBeDisabled();
  });

  it('disables sign out button while changing password', async () => {
    // Using a function that never resolves to simulate async loading state
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    changePasswordApi.mockImplementation(() => new Promise(() => {}));
    renderPage();
    await fill('old-pass', 'New-pass-1', 'New-pass-1');

    expect(screen.getByRole('button', { name: /Saving/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
  });

  it('allows sign out even if password validation fails', async () => {
    logoutApi.mockResolvedValue(null);
    renderPage();
    // Fill with invalid data (passwords don't match)
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Current password'), 'old-pass');
    await user.type(screen.getByLabelText('New password'), 'New-pass-1');
    await user.type(screen.getByLabelText('Confirm new password'), 'New-pass-2');

    // Sign out button should still work
    const signOutButton = screen.getByRole('button', { name: 'Sign out' });
    expect(signOutButton).not.toBeDisabled();
    await user.click(signOutButton);

    expect(logoutApi).toHaveBeenCalled();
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
