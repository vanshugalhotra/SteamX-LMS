import { render, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import type { School } from '../model/types';

const mocks = vi.hoisted(() => ({
  useSchool: vi.fn(),
  useSession: vi.fn(),
}));

vi.mock('../queries', () => ({ useSchool: mocks.useSchool }));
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

describe('SchoolEditPage purge access', () => {
  it('shows the purge action only to admins', () => {
    renderPage('teacher');
    expect(screen.queryByRole('button', { name: 'Permanently delete school data' })).toBeNull();

    const adminView = renderPage('admin');
    expect(
      adminView.getByRole('button', { name: 'Permanently delete school data' }),
    ).toBeInTheDocument();
  });
});
