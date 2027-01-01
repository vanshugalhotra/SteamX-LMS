import { useState } from 'react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PortalSidebar, SidebarCloseButton, SidebarCount } from '@/components/PortalSidebar';
import { PortalSidebarAccount } from '@/features/auth/components/PortalSidebarAccount';
import {
  navActiveClass,
  navCompactClass,
  navIdleClass,
  navItemClass,
} from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { PATHS } from '@/lib/paths';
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
}

export function StudentSidebar({ isOpen, onClose }: StudentSidebarProps) {
  const toDo = useStudentDashboardAssignments().data?.total ?? 0;
  const [compact, setCompact] = useState(false);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      navItemClass,
      'min-h-13',
      compact && navCompactClass,
      isActive ? navActiveClass : navIdleClass,
    );

  return (
    <PortalSidebar
      id="student-navigation"
      label="Student navigation"
      isOpen={isOpen}
      onClose={onClose}
      compact={compact}
      onCompactChange={setCompact}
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
          <SidebarCloseButton isOpen={isOpen} onClose={onClose} />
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
                <SidebarCount count={waiting} label="to do" compact={compact} />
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
    </PortalSidebar>
  );
}
