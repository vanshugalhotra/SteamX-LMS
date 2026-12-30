import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PortalSearch } from './PortalSearch';

describe('PortalSearch', () => {
  it('navigates to a matching page', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/steamx/student/courses']}>
        <Routes>
          <Route
            path="/steamx/student/*"
            element={
              <>
                <PortalSearch
                  items={[
                    { label: 'Dashboard', to: '/steamx/student/dashboard', group: 'Student' },
                    { label: 'Courses', to: '/steamx/student/courses', group: 'Student' },
                  ]}
                />
                <span>Student shell</span>
              </>
            }
          />
          <Route path="/steamx/student/dashboard" element={<h1>Dashboard page</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    const search = screen.getByRole('combobox', { name: 'Search pages' });
    await user.type(search, 'Dashboard');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();
  });
});
