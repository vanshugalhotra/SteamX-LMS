import { useLayoutEffect, useRef } from 'react';
import { Menu } from 'lucide-react';
import { Outlet, useLocation } from 'react-router';
import { AccountMenu } from '@/components/AccountMenu';
import { StudentSidebar } from './StudentSidebar';
import { PortalSearch, type PortalSearchItem } from '@/components/PortalSearch';
import { CalendarDate } from '@/components/CalendarDate';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { usePortalDrawer } from '@/lib/use-portal-drawer';
import { PortalIcon } from '@/components/PortalIcon';
import { useStudentDashboardAssignments, useStudentDashboardCourses } from '../queries';

const APP_TITLE = 'SteamX LMS';

const PAGES: PortalSearchItem[] = [
  {
    label: 'Dashboard',
    to: PATHS.student.dashboard,
    group: 'Student',
    icon: <PortalIcon name="dashboard" />,
  },
  {
    label: 'Courses',
    to: PATHS.student.courses,
    group: 'Student',
    icon: <PortalIcon name="courses" />,
  },
  {
    label: 'Assignments',
    to: PATHS.student.assignments,
    group: 'Student',
    icon: <PortalIcon name="assignments" />,
  },
  {
    label: 'Grades',
    to: PATHS.student.grades,
    group: 'Student',
    icon: <PortalIcon name="grades" />,
  },
  {
    label: 'Change password',
    to: PATHS.changePassword,
    group: 'Account',
    icon: <PortalIcon name="resets" />,
  },
];

/** Open courses and work to do. Empty while they load or when that failed. */
function useSearchableWork(): PortalSearchItem[] {
  const courses = useStudentDashboardCourses().data ?? [];
  const assignments = useStudentDashboardAssignments().data?.items ?? [];
  return [
    ...courses
      .filter(({ state }) => state !== 'ACCESS_ENDED')
      .map(({ deliveryId, deliveryLabel, courseTitle }) => ({
        label: courseTitle,
        to: PATHS.student.course(deliveryId),
        group: deliveryLabel,
        icon: <PortalIcon name="courses" />,
      })),
    ...assignments.map(({ deliveryId, assignmentId, title, dueAt }) => ({
      label: title,
      to: PATHS.student.assignment(deliveryId, assignmentId),
      group: describeDueDate(dueAt),
      icon: <PortalIcon name="assignments" />,
    })),
  ];
}

export function StudentLayout() {
  const { menuOpen, openMenu, closeMenu, menuButtonRef, mainRef } = usePortalDrawer({
    focusHeading: true,
  });
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const searchableWork = useSearchableWork();

  const section = PAGES.find(({ to }) => pathname === to || pathname.startsWith(`${to}/`))?.label;
  // A layout effect, so that a page's own title, set in an effect, is not overwritten.
  useLayoutEffect(() => {
    document.title = section ? `${section} · ${APP_TITLE}` : APP_TITLE;
    return () => {
      document.title = APP_TITLE;
    };
  }, [section, pathname]);

  return (
    <div className="flex min-h-svh bg-canvas">
      <a
        href="#student-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <StudentSidebar isOpen={menuOpen} onClose={closeMenu} closeButtonRef={closeButtonRef} />
      <div inert={menuOpen} className="min-w-0 flex-1">
        <header className="sticky top-0 z-15 grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-white px-4 py-2 sm:gap-3 sm:px-6 2xl:grid-cols-[minmax(0,1fr)_minmax(20rem,32.5rem)_minmax(0,1fr)] lg:gap-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              aria-controls="student-navigation"
              onClick={openMenu}
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            {/* No room for it next to search on a phone. */}
            <div className="max-sm:hidden">
              <CalendarDate />
            </div>
          </div>
          <PortalSearch
            items={[...PAGES, ...searchableWork]}
            quickActions={PAGES}
            placeholder="Search or jump to a page"
            ariaLabel="Search or jump to a page"
            className="mx-0 min-w-0 max-sm:w-full max-sm:max-w-none lg:mx-auto lg:w-full"
          />
          <div className="min-w-0 lg:justify-self-end">
            <AccountMenu />
          </div>
        </header>
        <main
          ref={mainRef}
          id="student-main"
          tabIndex={-1}
          aria-label="Student portal"
          // Below the sticky header when the skip link jumps here.
          className="scroll-mt-16 px-4 py-6 outline-none sm:px-6 lg:px-8"
        >
          <div className="mx-auto w-full max-w-300">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
