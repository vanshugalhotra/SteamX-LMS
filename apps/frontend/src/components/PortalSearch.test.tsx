import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PortalSearch } from './PortalSearch';

function renderSearch() {
  return render(
    <MemoryRouter initialEntries={['/steamx/student/courses']}>
      <Routes>
        <Route
          path="/steamx/student/*"
          element={
            <PortalSearch
              items={[
                { label: 'Dashboard', to: '/steamx/student/dashboard', group: 'Student' },
                { label: 'Courses', to: '/steamx/student/courses', group: 'Student' },
              ]}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PortalSearch', () => {
  it('supports Ctrl+K, filtering, keyboard selection, and the current page', async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.keyboard('{Control>}k{/Control}');
    const search = screen.getByRole('combobox', { name: 'Search pages' });
    expect(search).toHaveFocus();

    await user.type(search, 'Courses');
    expect(screen.getByRole('option', { name: /Courses/ })).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(search).toHaveValue('');
  });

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

  it('closes as soon as focus leaves and stays open when focus comes straight back', async () => {
    const user = userEvent.setup();
    renderSearch();
    const search = screen.getByRole('combobox', { name: 'Search pages' });

    await user.click(search);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    // No delayed close: a timer left behind here fires after the page (or test) is gone.
    act(() => {
      search.blur();
    });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(search);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('keeps the results open while a result is pressed, then selects it', async () => {
    const user = userEvent.setup();
    renderSearch();
    const search = screen.getByRole('combobox', { name: 'Search pages' });
    await user.type(search, 'Courses');
    const option = screen.getByRole('option', { name: /Courses/ });

    await user.pointer({ keys: '[MouseLeft>]', target: option });
    expect(search).toHaveFocus();
    expect(option).toBeInTheDocument();

    await user.pointer({ keys: '[/MouseLeft]', target: option });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('lets keyboard users tab into the results', async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.click(screen.getByRole('combobox', { name: 'Search pages' }));
    await user.tab();

    expect(screen.getByRole('option', { name: /Dashboard/ })).toHaveFocus();
  });

  it('offers to search the lists when no page matches', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/home']}>
        <Routes>
          <Route
            path="/home"
            element={
              <PortalSearch
                items={[{ label: 'Dashboard', to: '/home' }]}
                listSearches={[{ name: 'students', to: '/students' }]}
              />
            }
          />
          <Route path="/students" element={<SearchParams />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(screen.getByRole('combobox'), 'Alex M');
    expect(screen.getByRole('option', { name: /Search students for "Alex M"/ })).toBeVisible();
    await user.keyboard('{Enter}');

    expect(await screen.findByText('?q=Alex+M')).toBeInTheDocument();
  });

  it('says once that nothing matches when there are no lists to search', async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.type(screen.getByRole('combobox'), 'zzz');

    expect(screen.getAllByText(/No pages/)).toHaveLength(1);
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });
});

function SearchParams() {
  return <p>{useLocation().search}</p>;
}
