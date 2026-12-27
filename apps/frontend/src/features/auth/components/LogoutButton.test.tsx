import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { PATHS } from '@/lib/paths';
import { logout } from '../api/api';
import { LogoutButton } from './LogoutButton';

vi.mock('../api/api', () => ({ fetchSession: vi.fn(), login: vi.fn(), logout: vi.fn() }));

function renderForm(hasChanges: boolean) {
  const router = createMemoryRouter(
    [
      {
        path: '/form',
        element: (
          <>
            <UnsavedChangesGuard when={hasChanges} />
            <LogoutButton />
          </>
        ),
      },
      { path: PATHS.login, element: <p>Login page</p> },
    ],
    { initialEntries: ['/form'] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('LogoutButton', () => {
  beforeEach(() => {
    vi.mocked(logout).mockReset().mockResolvedValue(null);
  });

  it('signs out at once without unsaved changes', async () => {
    renderForm(false);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Login page')).toBeInTheDocument();
  });

  it('keeps the session when the user goes back to an unsaved form', async () => {
    const user = userEvent.setup();
    const router = renderForm(true);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('dialog', { name: 'Sign out without saving?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));

    expect(logout).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/form');
  });

  it('asks only once, then leaves the unsaved form', async () => {
    const user = userEvent.setup();
    renderForm(true);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledOnce();
  });

  it('stays on the form when signing out fails', async () => {
    vi.mocked(logout).mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    const router = renderForm(true);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledOnce();
    });
    expect(router.state.location.pathname).toBe('/form');
  });
});
