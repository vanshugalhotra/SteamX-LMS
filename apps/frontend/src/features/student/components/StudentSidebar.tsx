import { useEffect, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Award, BookOpen, ClipboardList, Home, X } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { StudentSidebarFooter } from './StudentSidebarFooter';
import { cn } from '@/lib/utils';
import { PATHS } from '@/lib/paths';

const linkClass =
  'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring/40';

interface StudentSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export function StudentSidebar({ isOpen, onClose, closeButtonRef }: StudentSidebarProps) {
  function keepFocusInDrawer(event: ReactKeyboardEvent<HTMLElement>) {
    if (!isOpen || event.key !== 'Tab') return;
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled])',
    );
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);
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
      linkClass,
      isActive
        ? 'bg-white font-semibold text-gray-900 shadow-md'
        : 'text-gray-600 hover:bg-teal-100 hover:text-teal-900',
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
          'fixed inset-y-0 left-0 z-30 flex w-68.5 flex-col gap-5 overflow-y-auto border-r border-gray-200 bg-gray-50 p-5 transition-[transform,visibility] duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0 lg:visible lg:p-6',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <Link to={PATHS.student.dashboard} aria-label="Student dashboard" onClick={onClose}>
            <Logo accent="teal" variant="compact" />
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
            <Home className="size-5" aria-hidden="true" />
            Dashboard
          </NavLink>
          <NavLink to={PATHS.student.courses} className={navClass} onClick={onClose}>
            <BookOpen className="size-5" aria-hidden="true" />
            Courses
          </NavLink>
          <span aria-disabled="true" className={cn(linkClass, 'cursor-not-allowed text-gray-400')}>
            <ClipboardList className="size-5" aria-hidden="true" />
            Assignments
          </span>
          <span aria-disabled="true" className={cn(linkClass, 'cursor-not-allowed text-gray-400')}>
            <Award className="size-5" aria-hidden="true" />
            Grades
          </span>
        </nav>

        <StudentSidebarFooter />
      </aside>
    </>
  );
}
