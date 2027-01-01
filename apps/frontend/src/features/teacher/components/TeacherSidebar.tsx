import { useState } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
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
import { useTeacherDashboardToGrade } from '@/features/teacher/dashboard/queries';
import { PATHS } from '@/lib/paths';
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

  return (
    <PortalSidebar
      id="teacher-navigation"
      label="Teacher navigation"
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
            to={PATHS.teacher.dashboard}
            aria-label="Teacher home"
            onClick={onClose}
            className={cn(compact && 'lg:mx-auto')}
          >
            <Logo collapsed={compact} />
          </Link>
          <SidebarCloseButton isOpen={isOpen} onClose={onClose} />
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
                  compact && navCompactClass,
                  active ? navActiveClass : navIdleClass,
                )}
              >
                <PortalIcon name={icon} />
                <span className={cn(compact && 'lg:sr-only')}>{label}</span>
                <SidebarCount count={waiting} label="to grade" compact={compact} />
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
    </PortalSidebar>
  );
}
