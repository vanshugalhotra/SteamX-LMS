import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
import { PortalIcon } from '@/components/PortalIcon';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function TeacherSidebar() {
  const [compact, setCompact] = useState(false);
  const { pathname } = useLocation();
  const isDashboardPath = pathname === PATHS.teacher.dashboard;
  const assignmentsPath = PATHS.teacher.assignments;
  const isAssignmentsPath =
    pathname === PATHS.teacher.assignments ||
    /^\/steamx\/teacher\/deliveries\/[^/]+\/assignments(?:\/|$)/.test(pathname);
  const isDeliveriesPath =
    pathname === PATHS.teacher.deliveries ||
    /^\/steamx\/teacher\/deliveries\/[^/]+(?:\/students)?\/?$/.test(pathname);

  return (
    <aside
      className={cn(
        'relative z-30 border-r border-gray-200 bg-white lg:w-64 lg:shrink-0 lg:overflow-visible',
        compact && 'lg:w-21',
      )}
    >
      <div className="flex flex-col gap-3 p-4 lg:sticky lg:top-0 lg:h-svh lg:p-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to={PATHS.teacher.dashboard}
            aria-label="Teacher home"
            className={cn('group', compact && 'lg:mx-auto')}
          >
            <Logo
              key={`teacher-logo-${compact ? 'compact' : 'expanded'}`}
              accent="teal"
              variant="compact"
              markClassName={cn(
                'transition-transform duration-300 ease-out',
                compact && 'portal-logo-collapse',
                'motion-safe:group-hover:rotate-12 motion-safe:group-hover:scale-110 motion-reduce:transition-none',
              )}
              className={
                compact ? 'lg:[&>img:first-child]:size-16 lg:[&>img+img]:hidden' : undefined
              }
            />
          </Link>
          <LogoutButton className="lg:hidden" />
        </div>
        <nav
          aria-label="Teacher"
          className="flex gap-1 overflow-x-auto pb-1 lg:mt-2 lg:flex-col lg:overflow-visible"
        >
          <Link
            to={PATHS.teacher.dashboard}
            aria-current={isDashboardPath ? 'page' : undefined}
            className={cn(
              navItemClass,
              'shrink-0 whitespace-nowrap',
              compact &&
                'lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0 lg:before:hidden',
              isDashboardPath ? navActiveClass : navIdleClass,
            )}
          >
            <PortalIcon name="dashboard" />
            <span className={cn(compact && 'lg:sr-only')}>Dashboard</span>
          </Link>
          <Link
            to={PATHS.teacher.deliveries}
            aria-current={isDeliveriesPath ? 'page' : undefined}
            className={cn(
              navItemClass,
              'shrink-0 whitespace-nowrap',
              compact &&
                'lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0 lg:before:hidden',
              isDeliveriesPath ? navActiveClass : navIdleClass,
            )}
          >
            <PortalIcon name="deliveries" />
            <span className={cn(compact && 'lg:sr-only')}>My Deliveries</span>
          </Link>
          <Link
            to={assignmentsPath}
            aria-current={isAssignmentsPath ? 'page' : undefined}
            className={cn(
              navItemClass,
              'shrink-0 whitespace-nowrap',
              compact &&
                'lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0 lg:before:hidden',
              isAssignmentsPath ? navActiveClass : navIdleClass,
            )}
          >
            <PortalIcon name="assignments" />
            <span className={cn(compact && 'lg:sr-only')}>My Assignments</span>
          </Link>
        </nav>
        <PortalSidebarAccount compact={compact} className="hidden lg:block" />
        <button
          type="button"
          data-desktop-only="true"
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact}
          onClick={() => {
            setCompact((value) => !value);
          }}
          className="absolute top-9 -right-3.5 z-50 hidden size-7 place-items-center rounded-full border border-gray-200 bg-white text-brand-navy shadow-md outline-none transition-colors hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid"
        >
          <ChevronLeft
            className={cn('size-3.5 transition-transform', compact && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </div>
    </aside>
  );
}
