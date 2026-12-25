import { render, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import type { School } from '../model/types';

const mocks = vi.hoisted(() => ({
  useSchool: vi.fn(),
  useUsers: vi.fn(),
  useClassSections: vi.fn(),
  useSubscriptions: vi.fn(),
  useDeliveries: vi.fn(),
}));
vi.mock('../queries', () => ({ useSchool: mocks.useSchool }));
vi.mock('@/features/admin/users/queries', () => ({ useUsers: mocks.useUsers }));
vi.mock('@/features/admin/class-sections/queries', () => ({
  useClassSections: mocks.useClassSections,
}));
vi.mock('@/features/admin/subscriptions/queries', () => ({
  useSubscriptions: mocks.useSubscriptions,
}));
vi.mock('@/features/admin/deliveries/queries', () => ({ useDeliveries: mocks.useDeliveries }));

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

function renderPage() {
  render(
    <TestRouter initialEntries={[PATHS.admin.schoolView(school.id)]}>
      <Routes>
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

it('links each count to the list with the same filter', () => {
  renderPage();

  const active = `?schoolId=school-1&status=ACTIVE`;
  const links = [
    ['Active teachers 4', `${PATHS.admin.teachers}${active}`],
    ['Active students 120', `${PATHS.admin.students}${active}`],
    ['Classes 6', `${PATHS.admin.classSections}?schoolId=school-1`],
    ['Active subscriptions 2', `${PATHS.admin.subscriptions}${active}`],
    ['Active deliveries 3', `${PATHS.admin.deliveries}${active}`],
    ['Edit school', PATHS.admin.schoolEdit('school-1')],
  ];
  for (const [name, href] of links) {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  }
  expect(mocks.useUsers).toHaveBeenCalledWith(
    expect.objectContaining({ role: 'teacher', status: 'ACTIVE', schoolId: 'school-1', limit: 1 }),
  );
  expect(screen.getByText(/Added 12 Oct 2026/)).toBeInTheDocument();
});

it('keeps the page usable when a count fails', () => {
  mocks.useDeliveries.mockReturnValue({ data: undefined, isError: true });
  renderPage();

  expect(screen.getByRole('link', { name: 'Active deliveries Not available' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Classes 6' })).toBeInTheDocument();
});

it('does not offer to add records to an inactive school', () => {
  mocks.useSchool.mockReturnValue({
    data: { ...school, status: 'INACTIVE' },
    isPending: false,
    error: null,
  });
  renderPage();

  expect(screen.getByRole('status')).toHaveTextContent('This school is inactive');
  expect(screen.queryByRole('link', { name: 'Add teacher' })).toBeNull();
});

it('explains when the school does not exist', () => {
  mocks.useSchool.mockReturnValue({
    data: undefined,
    isPending: false,
    error: new ApiError(404, 'x', { code: 'NOT_FOUND' }),
  });
  renderPage();

  expect(screen.getByRole('link', { name: 'Back to schools' })).toBeInTheDocument();
  expect(mocks.useUsers).not.toHaveBeenCalledWith(expect.objectContaining({ schoolId: '' }));
});
