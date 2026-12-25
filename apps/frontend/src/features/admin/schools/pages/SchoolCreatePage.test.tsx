import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';

const createMock = vi.hoisted(() => vi.fn());
vi.mock('../queries', () => ({
  useCreateSchool: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateSchool: () => ({ isPending: false }),
  useUpdateSchoolStatus: () => ({ isPending: false }),
}));

import { SchoolCreatePage } from './SchoolCreatePage';

it('offers the next setup steps for the new school', async () => {
  const user = userEvent.setup();
  createMock.mockResolvedValue({ id: 'school-9', name: 'River Valley School' });
  render(
    <TestRouter>
      <SchoolCreatePage />
    </TestRouter>,
  );

  const values = {
    'School name': 'River Valley School',
    'School code': 'rvs',
    City: 'Jaipur',
    State: 'Rajasthan',
    'Postal code': '302001',
    Country: 'India',
  };
  for (const [label, value] of Object.entries(values)) {
    await user.type(screen.getByRole('textbox', { name: `${label} (required)` }), value);
  }
  await user.click(screen.getByRole('button', { name: 'Create school' }));

  expect(
    await screen.findByRole('heading', { name: 'River Valley School was created' }),
  ).toBeInTheDocument();
  expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ code: 'RVS' }));
  const links = {
    'Add class section': `${PATHS.admin.classSectionNew}?schoolId=school-9`,
    'Add teacher': `${PATHS.admin.teacherNew}?schoolId=school-9`,
    'Add subscription': `${PATHS.admin.subscriptionNew}?schoolId=school-9`,
    'Open school': PATHS.admin.schoolView('school-9'),
  };
  for (const [name, href] of Object.entries(links)) {
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  }
});
