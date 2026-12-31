import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { UserListItem, UserListParams } from '../../users/model/types';

const mocks = vi.hoisted(() => ({ useUsers: vi.fn(), reset: vi.fn() }));

vi.mock('../../users/queries', () => ({
  useUsers: mocks.useUsers,
  useResetUserPassword: () => ({ mutateAsync: mocks.reset, reset: vi.fn(), isPending: false }),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: () => ({ id: 'admin-self' }) }));
vi.mock('../../schools/queries', () => ({
  useSchoolNames: () => new Map([['school-1', 'Northstar']]),
  useAnySchoolSearch: () => ({ options: [], isPending: false, isError: false }),
}));

import { CredentialResetsPage } from './CredentialResetsPage';

const alex: UserListItem = {
  id: 'user-1',
  steamxId: 'NORTH-ALEXM042',
  name: 'Alex Morgan',
  email: 'alex@school.test',
  status: 'ACTIVE',
  role: { key: 'teacher', name: 'Teacher' },
  userType: 'SCHOOL_STAFF',
  schoolId: 'school-1',
  createdAt: '2026-10-01T00:00:00.000Z',
  mustChangePassword: false,
};

function renderPage(path = '/') {
  render(
    <TestRouter initialEntries={[path]}>
      <CredentialResetsPage />
    </TestRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useUsers.mockImplementation((params: UserListParams) => ({
    data: { items: [alex], page: params.page, limit: params.limit, total: 1 },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }));
});

describe('CredentialResetsPage', () => {
  it('keeps the dialog open after a reset until the password slip is closed', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Reset password for Alex Morgan' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset password' });
    expect(within(dialog).getByText(/The old password stops working/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/New password/), 'Password1!');
    await user.click(within(dialog).getByRole('button', { name: 'Reset password' }));

    expect(await within(dialog).findByText('Password1!')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(within(dialog).getByText(/Close without saving the password/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close anyway' }));
    expect(screen.queryByText('Password1!')).not.toBeInTheDocument();
  });

  it('lists admins without a school filter and offers no reset on your own row', () => {
    const admin: UserListItem = {
      ...alex,
      role: { key: 'admin', name: 'Admin' },
      userType: 'PLATFORM_STAFF',
      schoolId: null,
    };
    mocks.useUsers.mockReturnValue({
      data: {
        items: [
          { ...admin, id: 'admin-2', name: 'Priya Rao' },
          { ...admin, id: 'admin-self', name: 'Sam Lee' },
        ],
        page: 1,
        limit: 20,
        total: 2,
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage('/?role=admin&schoolId=00000000-0000-4000-8000-000000000001');

    // The list request is the first one of a render; tab counts follow.
    expect(mocks.useUsers.mock.calls[0]?.[0]).toMatchObject({ role: 'admin', schoolId: undefined });
    expect(
      screen.getByRole('button', { name: 'Reset password for Priya Rao' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reset password for Sam Lee' }),
    ).not.toBeInTheDocument();
  });
});
