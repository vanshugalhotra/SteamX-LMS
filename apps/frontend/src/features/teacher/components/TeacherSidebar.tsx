import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { PortalIcon } from '@/components/PortalIcon';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function TeacherSidebar() {
  return (
    <aside className="border-r border-gray-200 bg-white lg:w-64 lg:shrink-0">
      <div className="flex flex-col gap-3 p-4 lg:sticky lg:top-0 lg:h-svh lg:p-6">
        <div className="flex items-center justify-between gap-3">
          <Link to={PATHS.teacher.deliveries} aria-label="Teacher home">
            <Logo accent="teal" variant="compact" />
          </Link>
          <LogoutButton className="lg:hidden" />
        </div>
        <nav
          aria-label="Teacher"
          className="flex gap-1 overflow-x-auto pb-1 lg:mt-2 lg:flex-col lg:overflow-visible"
        >
          <NavLink
            to={PATHS.teacher.deliveries}
            className={({ isActive }) =>
              cn(
                navItemClass,
                'shrink-0 whitespace-nowrap',
                isActive ? navActiveClass : navIdleClass,
              )
            }
          >
            <PortalIcon name="deliveries" />
            My Deliveries
          </NavLink>
        </nav>
        <PortalSidebarAccount className="hidden lg:block" />
      </div>
    </aside>
  );
}
