import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link, matchPath, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { useTeacherDashboardToGrade } from '@/features/teacher/dashboard/queries';
import { PATHS } from '@/lib/paths';
import { keepFocusInside } from '@/lib/use-portal-drawer';
import { cn } from '@/lib/utils';
import { TeacherDeskArt } from './TeacherDeskArt';

const NAV_ITEMS: { label: string; to: string; icon: IconName }[] = [
  { label: 'Dashboard', to: PATHS.teacher.dashboard, icon: 'dashboard' },
  { label: 'My deliveries', to: PATHS.teacher.deliveries, icon: 'deliveries' },
  { label: 'Assignments', to: PATHS.teacher.assignments, icon: 'assignments' },
];

const isInside = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

/** An assignment and its grading page have a delivery path, but belong to Assignments. */
function isActive(pathname: string, to: string) {
  const inAssignment = matchPath(`${PATHS.teacher.deliveryAssignments(':id')}/:page/*`, pathname);
  return inAssignment ? to === PATHS.teacher.assignments : isInside(pathname, to);
}

interface TeacherSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TeacherSidebar({ isOpen, onClose }: TeacherSidebarProps) {
  const { pathname } = useLocation();
  const toGrade = useTeacherDashboardToGrade().data?.total ?? 0;
  const [compact, setCompact] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [isOpen]);

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={onClose}
          tabIndex={-1}
          className="fixed inset-0 z-20 bg-black/45 lg:hidden"
        />
      )}
      <aside
        onKeyDown={isOpen ? keepFocusInside : undefined}
        id="teacher-navigation"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Teacher navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-gray-200 bg-white transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:visible lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          compact && 'lg:w-21',
        )}
      >
        <div
          className={cn(
            'scrollbar-subtle flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4',
            compact && 'lg:px-1',
          )}
        >
          <div className="flex items-center justify-between gap-3 lg:pt-2">
            <Link
              to={PATHS.teacher.dashboard}
              aria-label="Teacher home"
              onClick={onClose}
              className={cn(compact && 'lg:mx-auto')}
            >
              <Logo collapsed={compact} />
            </Link>
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Close menu"
              onClick={onClose}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-gray-900 outline-none hover:bg-gray-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Teacher" className="flex flex-col gap-1 lg:mt-2">
            {NAV_ITEMS.map(({ label, to, icon }) => {
              const active = isActive(pathname, to);
              const waiting = to === PATHS.teacher.assignments ? toGrade : 0;
              return (
                <Link
                  key={to}
                  to={to}
                  title={compact ? label : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={onClose}
                  className={cn(
                    navItemClass,
                    compact &&
                      'lg:mx-auto lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:p-0 lg:before:hidden',
                    active ? navActiveClass : navIdleClass,
                  )}
                >
                  <PortalIcon name={icon} />
                  <span className={cn(compact && 'lg:sr-only')}>{label}</span>
                  {waiting > 0 && (
                    <span
                      className={cn(
                        'ml-auto min-w-6 rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-semibold text-white',
                        compact && 'lg:absolute lg:top-1 lg:right-1 lg:ml-0 lg:min-w-5 lg:px-1',
                      )}
                    >
                      {waiting > 99 ? '99+' : waiting}
                      <span className="sr-only"> to grade</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
        {/* Stands on the line above the account. Short screens need the room for the links. */}
        <TeacherDeskArt
          className={cn(
            'mx-auto hidden w-48 shrink-0 [@media(min-height:36rem)]:block',
            compact && 'lg:hidden!',
          )}
        />
        <div className={cn('shrink-0 border-t border-border p-4', compact && 'lg:px-0')}>
          <PortalSidebarAccount compact={compact} className="hidden lg:flex" />
          <LogoutButton className="w-full lg:hidden" />
        </div>
        <button
          type="button"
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
      </aside>
    </>
  );
}
