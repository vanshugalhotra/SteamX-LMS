import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { StudentSidebarFooter } from './StudentSidebarFooter';
import { cn } from '@/lib/utils';
import { PortalIcon } from '@/components/PortalIcon';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { PATHS } from '@/lib/paths';

interface StudentSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export function StudentSidebar({ isOpen, onClose, closeButtonRef }: StudentSidebarProps) {
  const [compact, setCompact] = useState(false);
  function keepFocusInDrawer(event: ReactKeyboardEvent<HTMLElement>) {
    if (!isOpen || event.key !== 'Tab') return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]):not([data-desktop-only="true"])',
      ),
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [closeButtonRef, isOpen]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      navItemClass,
      compact &&
        'lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0 lg:before:hidden',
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
        onKeyDown={keepFocusInDrawer}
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
            className={cn('group', compact && 'lg:mx-auto')}
          >
            <Logo
              key={`student-logo-${compact ? 'compact' : 'expanded'}`}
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
        <nav aria-label="Student" className="flex flex-col gap-1">
          <NavLink to={PATHS.student.dashboard} end className={navClass} onClick={onClose}>
            <PortalIcon name="dashboard" />
            <span className={cn(compact && 'lg:sr-only')}>Dashboard</span>
          </NavLink>
          <NavLink to={PATHS.student.courses} className={navClass} onClick={onClose}>
            <PortalIcon name="courses" />
            <span className={cn(compact && 'lg:sr-only')}>Courses</span>
          </NavLink>
          <span
            aria-disabled="true"
            className={cn(
              navItemClass,
              'cursor-not-allowed opacity-50',
              compact && 'lg:size-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0',
            )}
          >
            <PortalIcon name="assignments" />
            <span className={cn(compact && 'lg:sr-only')}>Assignments</span>
          </span>
          <span
            aria-disabled="true"
            className={cn(
              navItemClass,
              'cursor-not-allowed opacity-50',
              compact && 'lg:size-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0',
            )}
          >
            <PortalIcon name="grades" />
            <span className={cn(compact && 'lg:sr-only')}>Grades</span>
          </span>
        </nav>

        <StudentSidebarFooter compact={compact} />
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
      </aside>
    </>
  );
}
