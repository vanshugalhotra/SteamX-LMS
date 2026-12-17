import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { StudentLayout } from './StudentLayout';

vi.mock('@/features/auth/queries', () => ({
  useSession: () => ({ name: 'Alex Student' }),
  useLogout: () => ({ isPending: false, mutate: vi.fn() }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={[PATHS.student.courses]}>
      <Routes>
        <Route element={<StudentLayout />}>
          <Route
            path={PATHS.student.dashboard}
            element={<h1 tabIndex={-1}>Dashboard content</h1>}
          />
          <Route path={PATHS.student.courses} element={<h1 tabIndex={-1}>Courses content</h1>} />
          <Route path={PATHS.student.grades} element={<h1 tabIndex={-1}>Grades content</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('StudentLayout navigation', () => {
  it('uses a bounded responsive mobile header grid', () => {
    renderLayout();

    const header = screen
      .getByRole('combobox', { name: 'Search or jump to a page' })
      .closest('header');
    expect(header).toHaveClass('grid-cols-[2.75rem_2.75rem_minmax(0,1fr)_2.75rem]');
    expect(header).toHaveClass('lg:grid-cols-[minmax(0,1fr)_minmax(20rem,32.5rem)_minmax(0,1fr)]');
  });

  it('shows a colorful calendar badge while keeping the full date available to assistive tech', () => {
    renderLayout();

    const date = screen
      .getByText(
        new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }),
      )
      .closest('time');
    expect(date).toHaveAttribute('datetime', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(date).toHaveTextContent(new Date().toLocaleDateString('en-GB', { weekday: 'long' }));
    expect(date?.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      new Date().toLocaleDateString('en-GB', { month: 'short' }),
    );
    expect(date?.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      String(new Date().getDate()),
    );
  });

  it('supports active navigation, opening the mobile menu, and Escape focus restoration', async () => {
    const user = userEvent.setup();
    renderLayout();

    expect(screen.getByRole('link', { name: 'Courses' })).toHaveAttribute('aria-current', 'page');
    const openButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(openButton);
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveFocus();
    expect(openButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Student navigation' })).toHaveAttribute(
      'aria-modal',
      'true',
    );
    expect(document.getElementById('student-main')).toHaveAttribute('inert');
    expect(document.body).toHaveStyle({ overflow: 'hidden' });

    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Student dashboard' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveFocus();
    expect(document.getElementById('student-main')).not.toHaveAttribute('inert');
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });

  it('exposes Grades in student navigation and keyboard page search', async () => {
    const user = userEvent.setup();
    renderLayout();

    expect(screen.getByRole('link', { name: 'Grades' })).toHaveAttribute(
      'href',
      PATHS.student.grades,
    );
    const search = screen.getByRole('combobox', { name: 'Search or jump to a page' });
    await user.type(search, 'Grades');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(await screen.findByRole('heading', { name: 'Grades content' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Grades' })).toHaveAttribute('aria-current', 'page');
  });

  it('offers a skip link first and focuses the page heading after route navigation', async () => {
    const user = userEvent.setup();
    renderLayout();

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    await user.tab();
    expect(skipLink).toHaveFocus();
    expect(skipLink).toHaveAttribute('href', '#student-main');
    expect(screen.getByRole('main', { name: 'Student portal' })).toHaveAttribute('tabindex', '-1');

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    await user.click(screen.getByRole('link', { name: /^Dashboard$/ }));

    expect(await screen.findByRole('heading', { name: 'Dashboard content' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('closes the mobile drawer and restores page focus when the viewport becomes desktop-sized', async () => {
    const user = userEvent.setup();
    let onBreakpointChange: ((event: MediaQueryListEvent) => void) | undefined;
    const desktopBreakpoint = {
      matches: false,
      media: '(min-width: 64rem)',
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        onBreakpointChange = listener;
      },
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopBreakpoint),
    );
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(document.getElementById('student-main')).toHaveAttribute('inert');

    const event = new Event('change') as MediaQueryListEvent;
    Object.defineProperty(event, 'matches', { value: true });
    act(() => {
      onBreakpointChange?.(event);
    });

    expect(await screen.findByRole('heading', { name: 'Courses content' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(document.getElementById('student-main')).not.toHaveAttribute('inert');
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });
});
