import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import type { School } from '../model/types';

const mocks = vi.hoisted(() => ({
  useSchool: vi.fn(),
  useSession: vi.fn(),
  remove: vi.fn(),
  useUsers: vi.fn(),
  useClassSections: vi.fn(),
  useSubscriptions: vi.fn(),
  useDeliveries: vi.fn(),
}));
vi.mock('../queries', () => ({
  useSchool: mocks.useSchool,
  useDeleteSchool: () => ({ mutateAsync: mocks.remove }),
}));
vi.mock('@/features/auth/queries', () => ({ useSession: mocks.useSession }));
vi.mock('../components/SchoolPurgeAction', () => ({
  SchoolPurgeAction: () => <button>Permanently delete school data</button>,
}));
vi.mock('@/features/admin/users/queries', () => ({ useUsers: mocks.useUsers }));
vi.mock('@/features/admin/class-sections/queries', () => ({
  useClassSections: mocks.useClassSections,
}));
vi.mock('@/features/admin/subscriptions/queries', () => ({
  useSubscriptions: mocks.useSubscriptions,
}));
vi.mock('@/features/deliveries/queries', () => ({ useDeliveries: mocks.useDeliveries }));

import { SchoolPage } from './SchoolPage';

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
  status: 'ACTIVE',
  createdAt: '2026-10-12T00:00:00.000Z',
  updatedAt: '2026-10-12T00:00:00.000Z',
};
const total = (count: number) => ({ data: { total: count }, isError: false });

function renderPage(roleKey = 'admin') {
  mocks.useSession.mockReturnValue({ roleKey });
  return render(
    <TestRouter initialEntries={[PATHS.admin.schoolView(school.id)]}>
      <Routes>
        <Route path={PATHS.admin.schools} element={<h1>Schools</h1>} />
        <Route path={PATHS.admin.schoolView(':id')} element={<SchoolPage />} />
      </Routes>
    </TestRouter>,
  );
}

beforeEach(() => {
  mocks.useSchool.mockReturnValue({ data: school, isPending: false, error: null });
  mocks.useUsers.mockImplementation(({ role }: { role: string }) =>
    total(role === 'teacher' ? 4 : 120),
  );
  mocks.useClassSections.mockReturnValue(total(6));
  mocks.useSubscriptions.mockReturnValue(total(2));
  mocks.useDeliveries.mockReturnValue(total(3));
});

describe('SchoolPage tab title', () => {
  it('shows the school name once it has loaded', () => {
    mocks.useSchool.mockReturnValue({ data: undefined, isPending: true, error: null });
    const first = renderPage();
    expect(document.title).toBe('School · Schools · STEAMX LMS');
    first.unmount();

    mocks.useSchool.mockReturnValue({ data: school, isPending: false, error: null });
    renderPage();
    expect(document.title).toBe('Greenfield Public School · Schools · STEAMX LMS');
  });
});

describe('SchoolPage unused school delete', () => {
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
});

describe('SchoolPage purge access', () => {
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
