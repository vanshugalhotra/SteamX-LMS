import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PortalSearch } from './PortalSearch';

function renderSearch(onSearch = vi.fn()) {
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
              onSearch={onSearch}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PortalSearch', () => {
  it('supports Ctrl+K, filtering, keyboard selection, and same-page search', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    renderSearch(onSearch);

    await user.keyboard('{Control>}k{/Control}');
    const search = screen.getByRole('combobox', { name: 'Search pages' });
    expect(search).toHaveFocus();

    await user.type(search, 'Courses');
    expect(screen.getByRole('option', { name: /Courses/ })).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(onSearch).toHaveBeenCalledWith('Courses');
    expect(onSearch).toHaveBeenLastCalledWith('');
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
    const onSearch = vi.fn();
    renderSearch(onSearch);
    const search = screen.getByRole('combobox', { name: 'Search pages' });
    await user.type(search, 'Courses');
    const option = screen.getByRole('option', { name: /Courses/ });

    await user.pointer({ keys: '[MouseLeft>]', target: option });
    expect(search).toHaveFocus();
    expect(option).toBeInTheDocument();

    await user.pointer({ keys: '[/MouseLeft]', target: option });
    expect(onSearch).toHaveBeenLastCalledWith('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('lets keyboard users tab into the results', async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.click(screen.getByRole('combobox', { name: 'Search pages' }));
    await user.tab();

    expect(screen.getByRole('option', { name: /Dashboard/ })).toHaveFocus();
  });
});
