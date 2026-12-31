import { useEffect, useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { PATHS } from '@/lib/paths';
import { keepFocusInside } from '@/lib/use-portal-drawer';
import { useStudentDashboardAssignments } from '../queries';
import { StudentLaunchArt } from './StudentLaunchArt';
import { Robot } from './StudentRobot';

/** `tile` is a light version of the colour of the page's banner. */
const NAV_ITEMS: { label: string; to: string; icon: IconName; tile: string }[] = [
  { label: 'Dashboard', to: PATHS.student.dashboard, icon: 'dashboard', tile: 'bg-coral-100' },
  { label: 'Courses', to: PATHS.student.courses, icon: 'courses', tile: 'bg-blue-100' },
  {
    label: 'Assignments',
    to: PATHS.student.assignments,
    icon: 'assignments',
    tile: 'bg-yellow-100',
  },
  { label: 'Grades', to: PATHS.student.grades, icon: 'grades', tile: 'bg-purple-100' },
];

interface StudentSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export function StudentSidebar({ isOpen, onClose, closeButtonRef }: StudentSidebarProps) {
  const toDo = useStudentDashboardAssignments().data?.total ?? 0;
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [closeButtonRef, isOpen]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      navItemClass,
      'min-h-13',
      compact &&
        'lg:mx-auto lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:p-0 lg:before:hidden',
      isActive ? navActiveClass : navIdleClass,
    );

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
        id="student-navigation"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Student navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-border bg-white transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:visible lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0',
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
              to={PATHS.student.dashboard}
              aria-label="Student dashboard"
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
              className="grid size-11 shrink-0 place-items-center rounded-lg text-neutral-900 outline-none hover:bg-neutral-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Student" className="flex flex-col gap-1 lg:mt-2">
            {NAV_ITEMS.map(({ label, to, icon, tile }) => {
              const waiting = to === PATHS.student.assignments ? toDo : 0;
              return (
                <NavLink
                  key={to}
                  to={to}
                  title={compact ? label : undefined}
                  className={navClass}
                  onClick={onClose}
                >
                  <PortalIcon name={icon} className={cn('size-9 rounded-lg', tile)} />
                  <span className={cn(compact && 'lg:sr-only')}>{label}</span>
                  {waiting > 0 && (
                    <span
                      className={cn(
                        'ml-auto min-w-6 rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-semibold text-white',
                        compact && 'lg:absolute lg:top-1 lg:right-1 lg:ml-0 lg:min-w-5 lg:px-1',
                      )}
                    >
                      {waiting > 99 ? '99+' : waiting}
                      <span className="sr-only"> to do</span>
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
        {/* Stands on the line above the account. Short screens need the room for the links. */}
        <StudentLaunchArt
          className={cn(
            'mx-auto hidden w-52 shrink-0 [@media(min-height:36rem)]:block',
            compact && 'lg:hidden!',
          )}
        />
        {compact && (
          <Robot lit className="mx-auto hidden shrink-0 lg:[@media(min-height:36rem)]:block" />
        )}
        <div className={cn('shrink-0 border-t border-border p-4', compact && 'lg:px-0')}>
          <PortalSidebarAccount compact={compact} />
          {/* The compact account shows nothing in the phone and tablet menu. */}
          {compact && <LogoutButton className="w-full lg:hidden" />}
        </div>
        <button
          type="button"
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact}
          onClick={() => {
            setCompact((value) => !value);
          }}
          className="absolute top-9 -right-3.5 z-50 hidden size-7 place-items-center rounded-full border border-border bg-white text-neutral-900 shadow-md outline-none transition-colors hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid"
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
