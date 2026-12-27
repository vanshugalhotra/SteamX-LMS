import { useRef } from 'react';
import { Menu } from 'lucide-react';
import { Outlet } from 'react-router';
import { useSession } from '@/features/auth/queries';
import { StudentSidebar } from './StudentSidebar';
import { PortalSearch } from '@/components/PortalSearch';
import { CalendarDate } from '@/components/CalendarDate';
import { PATHS } from '@/lib/paths';
import { usePortalDrawer } from '@/lib/use-portal-drawer';
import { PortalIcon } from '@/components/PortalIcon';

function initials(name: string | undefined) {
  if (!name?.trim()) return 'S';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function StudentLayout() {
  const { menuOpen, openMenu, closeMenu, menuButtonRef, mainRef } = usePortalDrawer({
    focusHeading: true,
  });
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const profile = useSession();

  return (
    <div className="flex min-h-svh bg-white">
      <a
        href="#student-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <StudentSidebar isOpen={menuOpen} onClose={closeMenu} closeButtonRef={closeButtonRef} />
      <main
        ref={mainRef}
        id="student-main"
        tabIndex={-1}
        aria-label="Student portal"
        inert={menuOpen}
        className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-7"
      >
        <header className="sticky top-0 z-15 -mx-4 mb-1.5 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_2.75rem] items-center gap-1.5 bg-white/95 px-2 py-1.5 shadow-sm backdrop-blur sm:-mx-6 sm:min-h-11 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3 sm:px-6 lg:-mx-8 2xl:grid-cols-[minmax(0,1fr)_minmax(20rem,32.5rem)_minmax(0,1fr)] lg:gap-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              aria-controls="student-navigation"
              onClick={openMenu}
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <CalendarDate />
          </div>
          <PortalSearch
            items={[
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
            ]}
            placeholder="Search or jump to a page"
            ariaLabel="Search or jump to a page"
            className="mx-0 min-w-0 max-sm:w-full max-sm:max-w-none lg:mx-auto lg:w-full"
          />
          <div className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 shadow-md sm:pr-3 lg:justify-self-end">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-500 text-sm font-semibold text-brand-navy"
            >
              {initials(profile?.name)}
            </span>
            <span className="min-w-0 max-sm:sr-only">
              <span className="block truncate text-xs font-semibold">{profile?.name}</span>
              <span className="block text-[11px] text-gray-600">Student</span>
            </span>
          </div>
        </header>
        <div className="space-y-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
