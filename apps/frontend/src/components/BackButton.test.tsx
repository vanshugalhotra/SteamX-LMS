import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { AdminCreatePage } from '@/features/admin/admins/pages/AdminCreatePage';
import { PATHS } from '@/lib/paths';
import { BackButton } from './BackButton';

vi.mock('@/features/admin/admins/components/AdminForm', () => ({
  AdminForm: ({ onDone }: { onDone: () => void }) => (
    <button type="button" onClick={onDone}>
      Save
    </button>
  ),
}));

const { dashboard, admins, adminNew, schools } = PATHS.admin;
let router: ReturnType<typeof createBrowserRouter>;

/** A real browser router: the button reads the entry number it keeps in `window.history`. */
function openAt(path: string) {
  window.history.replaceState(null, '', path);
  router = createBrowserRouter([
    {
      element: (
        <>
          <BackButton fallbackPath={dashboard} />
          <Outlet />
        </>
      ),
      children: [
        { path: dashboard, element: <h1>Dashboard</h1> },
        { path: admins, element: <h1>Admins</h1> },
        { path: adminNew, element: <AdminCreatePage /> },
        { path: schools, element: <UnsavedChangesGuard when /> },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
}

const goTo = (path: string) => act(() => router.navigate(path));
const clickBack = () => userEvent.click(screen.getByRole('button', { name: 'Back' }));

afterEach(() => {
  router.dispose();
});

describe('BackButton', () => {
  it('returns to the previous page with its filters', async () => {
    openAt(`${admins}?q=alex&page=2`);
    await goTo(dashboard);

    await clickBack();

    expect(await screen.findByRole('heading', { name: 'Admins' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=alex&page=2');
  });

  it('opens the dashboard after a direct link, then has nowhere left to go', async () => {
    openAt(admins);

    await clickBack();

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('does not reopen a form that was just saved', async () => {
    openAt(dashboard);
    await goTo(adminNew);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Admins' })).toBeInTheDocument();

    await clickBack();

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('asks before leaving unsaved changes', async () => {
    openAt(dashboard);
    await goTo(schools);

    await clickBack();

    expect(
      await screen.findByRole('dialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(schools);
  });

  it('opens the parent from a breadcrumb arrow after a direct link', async () => {
    window.history.replaceState(null, '', adminNew);
    router = createBrowserRouter([
      { path: admins, element: <h1>Admins</h1> },
      { path: adminNew, element: <AdminCreatePage /> },
    ]);
    render(<RouterProvider router={router} />);

    await clickBack();

    expect(await screen.findByRole('heading', { name: 'Admins' })).toBeInTheDocument();
  });
});
