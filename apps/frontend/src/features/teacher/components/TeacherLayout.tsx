import { useEffect } from 'react';
import { Menu } from 'lucide-react';
import { Outlet, useLocation, useMatch } from 'react-router';
import { AccountMenu } from '@/components/AccountMenu';
import { CalendarDate } from '@/components/CalendarDate';
import { PortalIcon } from '@/components/PortalIcon';
import { PortalSearch, type ListSearch, type PortalSearchItem } from '@/components/PortalSearch';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { usePortalDrawer } from '@/lib/use-portal-drawer';
import { useActiveTeacherDeliveries } from '../deliveries/queries';
import { TeacherSidebar } from './TeacherSidebar';

const APP_TITLE = 'SteamX LMS';

const PAGES: PortalSearchItem[] = [
  {
    label: 'Dashboard',
    to: PATHS.teacher.dashboard,
    group: 'Teaching',
    icon: <PortalIcon name="dashboard" />,
  },
  {
    label: 'My deliveries',
    to: PATHS.teacher.deliveries,
    group: 'Teaching',
    icon: <PortalIcon name="deliveries" />,
  },
  {
    label: 'Assignments',
    to: PATHS.teacher.assignments,
    group: 'Teaching',
    icon: <PortalIcon name="assignments" />,
  },
  {
    label: 'Change password',
    to: PATHS.changePassword,
    group: 'Account',
    icon: <PortalIcon name="resets" />,
  },
];

function deliveryPages(deliveries: Delivery[]): PortalSearchItem[] {
  return deliveries.map(({ id, label, course }) => ({
    label,
    to: PATHS.teacher.delivery(id),
    group: course.title,
    icon: <PortalIcon name="deliveries" />,
  }));
}

function listSearches(deliveries: Delivery[]): ListSearch[] {
  return [
    {
      name: 'assignments',
      to: PATHS.teacher.assignments,
      icon: <PortalIcon name="assignments" />,
    },
    ...deliveries.map(({ id, label, course }) => ({
      name: `students in ${label}`,
      to: PATHS.teacher.deliveryStudents(id),
      // One class can take several courses.
      group: course.title,
      icon: <PortalIcon name="students" />,
    })),
  ];
}

export function TeacherLayout() {
  const { menuOpen, openMenu, closeMenu, menuButtonRef, mainRef } = usePortalDrawer();
  const { pathname } = useLocation();
  const deliveryId = useMatch(`${PATHS.teacher.deliveries}/:id/*`)?.params.id;
  const deliveries = useActiveTeacherDeliveries().data ?? [];

  const section =
    deliveries.find(({ id }) => id === deliveryId)?.label ??
    PAGES.find(({ to }) => pathname === to || pathname.startsWith(`${to}/`))?.label;
  useEffect(() => {
    document.title = section ? `${section} · ${APP_TITLE}` : APP_TITLE;
    return () => {
      document.title = APP_TITLE;
    };
  }, [section]);

  return (
    <div className="flex min-h-svh bg-white">
      <a
        href="#teacher-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <TeacherSidebar isOpen={menuOpen} onClose={closeMenu} deliveries={deliveries} />
      <div id="teacher-content" className="min-w-0 flex-1" inert={menuOpen}>
        <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/95 px-3 py-3 shadow-sm backdrop-blur sm:px-5 lg:px-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                ref={menuButtonRef}
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={menuOpen}
                aria-controls="teacher-navigation"
                onClick={openMenu}
                className="grid size-11 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
              {/* No room for it next to search on a phone. */}
              <div className="max-sm:hidden">
                <CalendarDate />
              </div>
            </div>
            <PortalSearch
              items={[...PAGES, ...deliveryPages(deliveries)]}
              quickActions={PAGES}
              listSearches={listSearches(deliveries)}
              placeholder="Search or jump to a page"
              ariaLabel="Search or jump to a page"
              className="min-w-0 justify-self-center"
            />
            <AccountMenu />
          </div>
        </header>
        <main
          ref={mainRef}
          id="teacher-main"
          tabIndex={-1}
          aria-label="Teacher portal"
          className="space-y-6 p-5 lg:p-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
