import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { useStudentDashboardAssignments, useStudentDashboardCourses } from '../queries';
import { StudentLayout } from './StudentLayout';

vi.mock('@/features/auth/queries', () => ({
  useSession: () => ({ name: 'Alex Student', steamxId: 'SCH-ALEX', roleKey: 'student' }),
  useLogout: () => ({ isPending: false, mutate: vi.fn() }),
}));

vi.mock('../queries', () => ({
  useStudentDashboardAssignments: vi.fn(),
  useStudentDashboardCourses: vi.fn(),
}));

function mockWork(courses: unknown, assignments: unknown) {
  vi.mocked(useStudentDashboardCourses).mockReturnValue({ data: courses } as ReturnType<
    typeof useStudentDashboardCourses
  >);
  vi.mocked(useStudentDashboardAssignments).mockReturnValue({ data: assignments } as ReturnType<
    typeof useStudentDashboardAssignments
  >);
}

beforeEach(() => {
  mockWork(
    [
      { deliveryId: 'd1', deliveryLabel: 'Grade 5', courseTitle: 'Drones', state: 'IN_PROGRESS' },
      { deliveryId: 'd2', deliveryLabel: 'Grade 4', courseTitle: 'Drama', state: 'ACCESS_ENDED' },
    ],
    {
      total: 1,
      items: [
        {
          deliveryId: 'd1',
          assignmentId: 'a1',
          title: 'Design Journal',
          dueAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        },
      ],
    },
  );
});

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
    expect(header).toHaveClass('grid-cols-[auto_minmax(0,1fr)_auto]');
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
    expect(document.getElementById('student-main')?.closest('[inert]')).not.toBeNull();
    expect(document.body).toHaveStyle({ overflow: 'hidden' });

    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Student dashboard' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveFocus();
    expect(document.getElementById('student-main')?.closest('[inert]')).toBeNull();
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
    // The target must be below the header, or the search and account menu are not skipped.
    expect(screen.getByRole('main')).not.toContainElement(
      screen.getByRole('combobox', { name: 'Search or jump to a page' }),
    );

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
    expect(document.getElementById('student-main')?.closest('[inert]')).not.toBeNull();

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
    expect(document.getElementById('student-main')?.closest('[inert]')).toBeNull();
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });

  it('offers the SteamX ID, Change password and Sign out in the profile menu', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Account: Alex Student' }));

    expect(await screen.findByText('SCH-ALEX')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('finds open courses and work to do, but no ended course', async () => {
    const user = userEvent.setup();
    renderLayout();
    const search = screen.getByRole('combobox', { name: 'Search or jump to a page' });

    await user.type(search, 'dr');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'DronesGrade 5',
    ]);

    await user.clear(search);
    await user.type(search, 'journal');
    expect(screen.getByRole('option')).toHaveTextContent('Design JournalDue 3 days ago');
  });

  it('still finds pages when courses and work fail to load', async () => {
    mockWork(undefined, undefined);
    const user = userEvent.setup();
    renderLayout();

    await user.type(screen.getByRole('combobox', { name: 'Search or jump to a page' }), 'pass');
    expect(screen.getByRole('option')).toHaveTextContent('Change password');
  });

  it('names the browser tab after the page', async () => {
    const user = userEvent.setup();
    const { unmount } = renderLayout();
    expect(document.title).toBe('Courses · SteamX LMS');

    await user.click(screen.getByRole('link', { name: 'Grades' }));
    expect(document.title).toBe('Grades · SteamX LMS');
    unmount();
    expect(document.title).toBe('SteamX LMS');
  });

  it('shows the names on hover when the menu is collapsed', async () => {
    const user = userEvent.setup();
    renderLayout();

    expect(screen.getByRole('link', { name: 'Grades' })).not.toHaveAttribute('title');
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('link', { name: 'Grades' })).toHaveAttribute('title', 'Grades');
  });
});
