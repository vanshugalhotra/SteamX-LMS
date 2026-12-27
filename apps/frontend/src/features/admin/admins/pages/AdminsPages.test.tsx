import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { User, UserListParams } from '../../users/model/types';

const mocks = vi.hoisted(() => ({
  useUsers: vi.fn(),
  useUser: vi.fn(),
  useSession: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  status: vi.fn(),
  rename: vi.fn(),
  resetPassword: vi.fn(),
  remove: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), message: vi.fn(), error: mocks.toastError },
}));
vi.mock('@/features/auth/queries', () => ({ useSession: mocks.useSession }));
vi.mock('../../schools/queries', () => ({ useSchoolNames: () => new Map() }));
vi.mock('../../users/queries', async () => {
  // Real useMutation for delete, so its onSuccess/onError callbacks run as in the app.
  const { useMutation } = await import('@tanstack/react-query');
  return {
    useUsers: mocks.useUsers,
    useUser: mocks.useUser,
    useCreateAdmin: () => ({ mutateAsync: mocks.create, isPending: false }),
    useUpdateUser: () => ({ mutateAsync: mocks.update, isPending: false }),
    useUpdateUserStatus: () => ({ mutateAsync: mocks.status, isPending: false }),
    useRenameSteamxId: () => ({ mutateAsync: mocks.rename, isPending: false }),
    useResetUserPassword: () => ({
      mutateAsync: mocks.resetPassword,
      reset: vi.fn(),
      isPending: false,
    }),
    useDeleteUser: () =>
      useMutation({ mutationFn: (id: string) => mocks.remove(id) as Promise<null> }),
  };
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminCreatePage } from './AdminCreatePage';
import { AdminEditPage } from './AdminEditPage';
import { AdminsPage } from './AdminsPage';

const admin: User = {
  id: 'admin-1',
  steamxId: 'ADM-PRIYA',
  name: 'Priya Admin',
  email: 'priya@steamx.test',
  status: 'ACTIVE',
  role: { key: 'admin', name: 'Admin' },
  userType: 'PLATFORM_STAFF',
  schoolId: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  mustChangePassword: false,
  profile: null,
};

function adminRoutes(path: string, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <TestRouter initialEntries={[path]}>
        <Routes>
          <Route path={PATHS.admin.admins} element={<AdminsPage />} />
          <Route path={PATHS.admin.adminNew} element={<AdminCreatePage />} />
          <Route path={PATHS.admin.adminEdit(':id')} element={<AdminEditPage />} />
        </Routes>
      </TestRouter>
    </QueryClientProvider>
  );
}

function renderPage(path: string) {
  return render(adminRoutes(path, new QueryClient()));
}

async function fillCreateForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Priya Admin');
  await user.type(screen.getByRole('textbox', { name: /SteamX ID/ }), 'adm-priya');
  await user.type(screen.getByLabelText(/Password/), 'Password1!');
  await user.click(screen.getByRole('button', { name: 'Create admin' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.useSession.mockReturnValue({ id: 'admin-me' });
  mocks.useUsers.mockImplementation((params: UserListParams) => ({
    data: { items: [admin], page: params.page, limit: params.limit, total: 1 },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }));
  mocks.useUser.mockReturnValue({ data: admin, isPending: false, error: null, refetch: vi.fn() });
});

describe('Admins pages', () => {
  it('lists admins with add and edit links', () => {
    renderPage(PATHS.admin.admins);

    expect(mocks.useUsers).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin' }));
    expect(screen.getByRole('link', { name: 'Add admin' })).toHaveAttribute(
      'href',
      PATHS.admin.adminNew,
    );
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      PATHS.admin.adminEdit(admin.id),
    );
  });

  it('warns only when one active admin is left', () => {
    const { unmount } = renderPage(PATHS.admin.admins);
    expect(screen.getByText(/Only one active admin/)).toBeInTheDocument();
    unmount();
    mocks.useUsers.mockReturnValue({
      data: { items: [admin], page: 1, limit: 10, total: 2 },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage(PATHS.admin.admins);
    expect(screen.queryByText(/Only one active admin/)).not.toBeInTheDocument();
  });

  it('creates an admin with an upper-case ID and shows the login slip', async () => {
    mocks.create.mockResolvedValue(admin);
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminNew);

    await fillCreateForm(user);

    const slip = await screen.findByRole('dialog', { name: 'Login details' });
    expect(within(slip).getByText('Password1!')).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        steamxId: 'ADM-PRIYA',
        name: 'Priya Admin',
        email: null,
        password: 'Password1!',
      }),
    );
    await user.click(within(slip).getByRole('button', { name: 'Done' }));
    await user.click(within(slip).getByRole('button', { name: 'Close anyway' }));
    expect(await screen.findByRole('heading', { name: 'Admins' })).toBeInTheDocument();
  });

  it('shows a taken SteamX ID on its field', async () => {
    mocks.create.mockRejectedValue(new ApiError(409, 'x', { code: 'STEAMX_ID_TAKEN' }));
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminNew);

    await fillCreateForm(user);

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /SteamX ID/ })).toBeInvalid();
    });
    expect(screen.getByText('This SteamX ID is already in use.')).toBeInTheDocument();
  });

  it('sends only the fields that apply to admins on edit', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    const name = screen.getByRole('textbox', { name: /Full name/ });
    await user.clear(name);
    await user.type(name, 'Priya Rao');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(mocks.update).toHaveBeenCalledWith({
        id: admin.id,
        body: { name: 'Priya Rao', email: admin.email },
      });
    });
    expect(mocks.status).not.toHaveBeenCalled();
  });

  it('keeps edited fields and leaves status alone when newer data arrives', async () => {
    const user = userEvent.setup();
    const client = new QueryClient();
    const path = PATHS.admin.adminEdit(admin.id);
    const view = render(adminRoutes(path, client));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), ' edited');

    // Another admin deactivated this one and changed the email.
    mocks.useUser.mockReturnValue({
      data: { ...admin, status: 'INACTIVE', email: 'new@steamx.test' },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });
    view.rerender(adminRoutes(path, client));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(mocks.update).toHaveBeenCalledWith({
        id: admin.id,
        body: { name: 'Priya Admin edited', email: 'new@steamx.test' },
      });
    });
    expect(mocks.status).not.toHaveBeenCalled();
  });

  it('asks before deactivating', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    await user.click(screen.getByRole('radio', { name: 'Inactive' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deactivate Priya Admin?' });
    expect(mocks.status).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Save and deactivate' }));

    await waitFor(() => {
      expect(mocks.status).toHaveBeenCalledWith({ id: admin.id, status: 'INACTIVE' });
    });
  });

  it('renames with the admin ID format, not the school format', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    await user.click(screen.getByRole('button', { name: 'Rename SteamX ID' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename SteamX ID' });
    await user.type(within(dialog).getByRole('textbox'), 'priya.rao');
    await user.click(within(dialog).getByRole('button', { name: 'Rename SteamX ID' }));

    await waitFor(() => {
      expect(mocks.rename).toHaveBeenCalledWith({ id: admin.id, steamxId: 'PRIYA.RAO' });
    });
  });

  it('shows the new password after a reset', async () => {
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset password' });
    await user.type(within(dialog).getByLabelText(/New password/), 'Password1!');
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }));

    expect(await within(dialog).findByText('Password1!')).toBeInTheDocument();
    expect(mocks.resetPassword).toHaveBeenCalledWith({ id: admin.id, newPassword: 'Password1!' });
  });

  it('deletes after confirmation and returns to the list', async () => {
    mocks.remove.mockResolvedValue(null);
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Priya Admin?' });
    expect(mocks.remove).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Admins' })).toBeInTheDocument();
    expect(mocks.remove).toHaveBeenCalledWith(admin.id);
  });

  it('explains why an admin with history cannot be deleted', async () => {
    mocks.remove.mockRejectedValue(new ApiError(409, 'x', { code: 'USER_HAS_HISTORY' }));
    const user = userEvent.setup();
    renderPage(PATHS.admin.adminEdit(admin.id));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Priya Admin?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        expect.stringContaining('Deactivate them instead'),
        expect.anything(),
      );
    });
    expect(screen.getByRole('heading', { name: /Edit admin/ })).toBeInTheDocument();
  });

  it('hides status, reset and delete on your own account', () => {
    mocks.useSession.mockReturnValue({ id: admin.id });
    renderPage(PATHS.admin.adminEdit(admin.id));

    expect(screen.getByText(/This is your own account/)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Account status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset password' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('does not open the admin form for a teacher', () => {
    mocks.useUser.mockReturnValue({
      data: { ...admin, userType: 'SCHOOL_STAFF' },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage(PATHS.admin.adminEdit(admin.id));

    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});
