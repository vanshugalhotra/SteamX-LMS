import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { School, SchoolListParams } from '../model/types';
import { PATHS } from '@/lib/paths';

const { useSchoolsMock } = vi.hoisted(() => ({ useSchoolsMock: vi.fn() }));

vi.mock('../queries', () => ({ useSchools: useSchoolsMock }));

import { SchoolsPage } from './SchoolsPage';

const school: School = {
  id: 'school-1',
  code: 'GPS-JPR',
  name: 'Greenfield Public School',
  streetAddress: '12 Park Road',
  city: 'Jaipur',
  state: 'Rajasthan',
  postalCode: '302001',
  country: 'India',
  contactName: 'Asha Sharma',
  contactEmail: 'asha@greenfield.edu',
  contactPhone: '+91 98765 43210',
  status: 'ACTIVE',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const moreSchools: School[] = [
  {
    ...school,
    id: 'school-2',
    code: 'SPS-12',
    name: 'Subodh Public School',
    contactName: null,
    contactEmail: null,
    contactPhone: null,
  },
  {
    ...school,
    id: 'school-3',
    code: 'RVS',
    name: 'River Valley School',
    status: 'INACTIVE',
  },
];
const totals = { ALL: 3, ACTIVE: 2, INACTIVE: 1 };

describe('SchoolsPage', () => {
  beforeEach(() => {
    useSchoolsMock.mockReset().mockImplementation((params: SchoolListParams) => ({
      data: {
        items:
          params.limit === 1
            ? []
            : [school, ...moreSchools].filter(
                (item) => params.status === 'ALL' || item.status === params.status,
              ),
        page: params.page,
        limit: params.limit,
        total: totals[params.status],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }));
  });

  it('shows server-counted status filters and cards with school details and edit actions', () => {
    render(
      <TestRouter>
        <SchoolsPage />
      </TestRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Schools' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Schools' }).closest('section')).toHaveClass(
      'min-h-52',
    );
    expect(screen.queryByText('All schools')).not.toBeInTheDocument();
    expect(screen.queryByText('Active schools')).not.toBeInTheDocument();
    expect(screen.queryByText('Inactive schools')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All 3' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Active 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inactive 1' })).toBeInTheDocument();

    const schoolLink = screen.getByRole('link', { name: /Greenfield Public School/ });
    expect(schoolLink).toHaveAttribute('href', PATHS.admin.schoolView(school.id));
    expect(screen.getByRole('list')).toHaveClass('sm:grid-cols-2', 'xl:grid-cols-3');
    expect(schoolLink).toHaveClass('border-border', 'hover:border-neutral-400');
    expect(schoolLink).not.toHaveClass('motion-safe:hover:rotate-[0.4deg]');
    expect(schoolLink.querySelector('div[aria-hidden="true"]')).toHaveClass('bg-coral-500');
    expect(schoolLink).toHaveTextContent('GPS-JPR');
    expect(schoolLink).toHaveTextContent('Added 1 Oct 2026');
    expect(schoolLink).toHaveTextContent('12 Park Road');
    expect(schoolLink).toHaveTextContent('Jaipur, Rajasthan');
    expect(schoolLink).toHaveTextContent('Asha Sharma');
    expect(schoolLink).toHaveTextContent('asha@greenfield.edu');
    expect(
      screen
        .getByRole('link', { name: /Subodh Public School/ })
        .querySelector('div[aria-hidden="true"]'),
    ).toHaveClass('bg-yellow-500');
    expect(
      screen
        .getByRole('link', { name: /River Valley School/ })
        .querySelector('div[aria-hidden="true"]'),
    ).toHaveClass('bg-magenta-500');
    expect(screen.queryByText('Teachers')).not.toBeInTheDocument();
    expect(screen.queryByText('Students')).not.toBeInTheDocument();
  });

  it('opens a list filtered by the school from the card menu', async () => {
    const user = userEvent.setup();
    const ListLocation = () => <p>{useLocation().search}</p>;

    render(
      <TestRouter initialEntries={[PATHS.admin.schools]}>
        <Routes>
          <Route path={PATHS.admin.schools} element={<SchoolsPage />} />
          <Route path={PATHS.admin.teachers} element={<ListLocation />} />
        </Routes>
      </TestRouter>,
    );

    const trigger = screen.getByRole('button', { name: 'Actions for Greenfield Public School' });
    expect(trigger.closest('a')).toBeNull();
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Teachers' }));

    expect(await screen.findByText('?schoolId=school-1')).toBeInTheDocument();
  });

  it('passes the chosen status to the server-backed school list', async () => {
    const user = userEvent.setup();

    render(
      <TestRouter>
        <SchoolsPage />
      </TestRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Inactive 1' }));
    await waitFor(() => {
      expect(useSchoolsMock).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 9, q: '', status: 'INACTIVE' }),
      );
    });
  });
});
