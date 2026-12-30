import { render, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { ApiError } from '@/lib/api-client';
import type { School } from '../model/types';

const mocks = vi.hoisted(() => ({
  useSchool: vi.fn(),
}));

vi.mock('../queries', () => ({
  useSchool: mocks.useSchool,
}));
vi.mock('../components/SchoolForm', () => ({
  SchoolForm: () => <div>School form</div>,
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

function renderPage() {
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

describe('SchoolEditPage failed refetch', () => {
  const failed = (status: number) => ({
    data: school,
    isPending: false,
    error: new ApiError(status, 'x'),
    refetch: vi.fn(),
  });

  it('keeps the form when the school was already loaded', () => {
    mocks.useSchool.mockReturnValue(failed(503));
    renderPage();
    expect(screen.getByText('School form')).toBeInTheDocument();
  });

  it('shows not found when the school was deleted', () => {
    mocks.useSchool.mockReturnValue(failed(404));
    renderPage();
    expect(screen.getByText('School not found')).toBeInTheDocument();
    expect(screen.queryByText('School form')).toBeNull();
  });
});
