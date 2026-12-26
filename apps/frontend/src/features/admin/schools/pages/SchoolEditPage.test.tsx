import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { ApiError } from '@/lib/api-client';
import type { School } from '../model/types';

const mocks = vi.hoisted(() => ({
  useSchool: vi.fn(),
  useSession: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('../queries', () => ({
  useSchool: mocks.useSchool,
  useDeleteSchool: () => ({ mutateAsync: mocks.remove }),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: mocks.useSession }));
vi.mock('../components/SchoolForm', () => ({
  SchoolForm: () => <div>School form</div>,
}));
vi.mock('../components/SchoolPurgeAction', () => ({
  SchoolPurgeAction: () => <button>Permanently delete school data</button>,
}));

import { SchoolEditPage } from './SchoolEditPage';

const school: School = {
  id: 'school-1',
  code: 'GPS-12',
  name: 'Greenfield Public School',
  streetAddress: null,
  city: 'Jaipur',
  state: 'Rajasthan',
  postalCode: '302001',
  country: 'India',
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  status: 'INACTIVE',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

function renderPage(roleKey: string) {
  mocks.useSession.mockReturnValue({ roleKey });
  return render(
    <TestRouter initialEntries={[PATHS.admin.schoolEdit(school.id)]}>
      <Routes>
        <Route path={PATHS.admin.schools} element={<h1>Schools</h1>} />
        <Route path={PATHS.admin.schoolEdit(':id')} element={<SchoolEditPage />} />
      </Routes>
    </TestRouter>,
  );
}

beforeEach(() => {
  mocks.useSchool.mockReturnValue({
    data: school,
    isPending: false,
    error: null,
    refetch: vi.fn(),
  });
});

describe('SchoolEditPage unused school delete', () => {
  it('deletes after confirmation and returns to the list', async () => {
    const user = userEvent.setup();
    mocks.remove.mockResolvedValue(null);
    renderPage('admin');

    await user.click(screen.getByRole('button', { name: 'Delete unused school' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Greenfield Public School”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Schools' })).toBeInTheDocument();
    expect(mocks.remove).toHaveBeenCalledWith(school.id);
  });

  it('stays on the page and explains when the school has data', async () => {
    const user = userEvent.setup();
    mocks.remove.mockRejectedValue(
      new ApiError(409, 'x', {
        code: 'RESOURCE_IN_USE',
        details: { blockers: ['users', 'deliveries'] },
      }),
    );
    renderPage('admin');

    await user.click(screen.getByRole('button', { name: 'Delete unused school' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Greenfield Public School”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This school has users and deliveries, so',
    );
  });
});

describe('SchoolEditPage purge access', () => {
  it('shows the delete actions only to admins', () => {
    renderPage('teacher');
    expect(screen.queryByRole('button', { name: 'Delete unused school' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Permanently delete school data' })).toBeNull();

    const adminView = renderPage('admin');
    expect(
      adminView.getByRole('button', { name: 'Permanently delete school data' }),
    ).toBeInTheDocument();
  });
});

describe('SchoolEditPage failed refetch', () => {
  const failed = (status: number) => ({
    data: school,
    isPending: false,
    error: new ApiError(status, 'x'),
    refetch: vi.fn(),
  });

  it('keeps the form when the school was already loaded', () => {
    mocks.useSchool.mockReturnValue(failed(503));
    renderPage('admin');
    expect(screen.getByText('School form')).toBeInTheDocument();
  });

  it('shows not found when the school was deleted', () => {
    mocks.useSchool.mockReturnValue(failed(404));
    renderPage('admin');
    expect(screen.getByText('School not found')).toBeInTheDocument();
    expect(screen.queryByText('School form')).toBeNull();
  });
});
