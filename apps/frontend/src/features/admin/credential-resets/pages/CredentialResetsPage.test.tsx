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

function renderPage() {
  render(
    <TestRouter>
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
  it('loads one role at a time and shows email only for teachers', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(mocks.useUsers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ role: 'teacher' }),
    );
    expect(screen.getByText('Northstar')).toBeInTheDocument();
    expect(screen.getByText('alex@school.test')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Students' }));
    expect(mocks.useUsers).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'student' }));
    expect(screen.queryByText('alex@school.test')).not.toBeInTheDocument();
  });

  it('keeps the dialog open after a reset until the password slip is closed', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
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
});
