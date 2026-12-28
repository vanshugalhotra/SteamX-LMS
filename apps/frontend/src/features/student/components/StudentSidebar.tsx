import { useEffect, useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { StudentSidebarFooter } from './StudentSidebarFooter';
import { cn } from '@/lib/utils';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { PATHS } from '@/lib/paths';
import { keepFocusInside } from '@/lib/use-portal-drawer';

const NAV_ITEMS: { label: string; to: string; icon: IconName }[] = [
  { label: 'Dashboard', to: PATHS.student.dashboard, icon: 'dashboard' },
  { label: 'Courses', to: PATHS.student.courses, icon: 'courses' },
  { label: 'Assignments', to: PATHS.student.assignments, icon: 'assignments' },
  { label: 'Grades', to: PATHS.student.grades, icon: 'grades' },
];

interface StudentSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export function StudentSidebar({ isOpen, onClose, closeButtonRef }: StudentSidebarProps) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [closeButtonRef, isOpen]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      navItemClass,
      compact &&
        'lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-lg lg:px-0 lg:py-0 lg:before:hidden',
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
          'fixed inset-y-0 left-0 z-30 flex w-68.5 flex-col gap-5 overflow-y-auto [scrollbar-color:var(--color-gray-400)_transparent] scrollbar-thin border-r border-gray-200 bg-white p-5 transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0 lg:visible lg:p-6',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          compact && 'lg:w-21',
        )}
      >
        <div className="flex items-center justify-between gap-2">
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
            className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-900 outline-none hover:bg-gray-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Student" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ label, to, icon }) => (
            <NavLink
              key={to}
              to={to}
              title={compact ? label : undefined}
              className={navClass}
              onClick={onClose}
            >
              <PortalIcon name={icon} />
              <span className={cn(compact && 'lg:sr-only')}>{label}</span>
            </NavLink>
          ))}
        </nav>

        <StudentSidebarFooter compact={compact} />
      </aside>
      <button
        type="button"
        data-desktop-only="true"
        aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!compact}
        onClick={() => {
          setCompact((value) => !value);
        }}
        className={cn(
          'fixed top-9 z-50 hidden size-7 -translate-x-1/2 place-items-center rounded-full border border-gray-200 bg-white text-brand-navy shadow-md outline-none transition-[left,color,border-color] hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid',
          compact ? 'left-21' : 'left-64',
        )}
      >
        <ChevronLeft
          className={cn('size-3.5 transition-transform', compact && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
    </>
  );
}
