import { useEffect, useRef, useState } from 'react';
import { Calendar, Menu } from 'lucide-react';
import { Outlet } from 'react-router';
import { useSession } from '@/features/auth/queries';
import { StudentSidebar } from './StudentSidebar';

function initials(name: string | undefined) {
  if (!name?.trim()) return 'S';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function formatToday(date: Date) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  return `${day}, ${weekday}`;
}

export function StudentLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasMenuOpen = useRef(false);
  const profile = useSession();
  const today = new Date();

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      wasMenuOpen.current = true;
    } else if (wasMenuOpen.current) {
      menuButtonRef.current?.focus();
      wasMenuOpen.current = false;
    }
  }, [menuOpen]);

  return (
    <div className="flex min-h-svh bg-white">
      <StudentSidebar
        isOpen={menuOpen}
        onClose={() => {
          setMenuOpen(false);
        }}
        closeButtonRef={closeButtonRef}
      />
      <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-7">
        <header className="mb-1.5 flex min-h-11 items-center gap-2 sm:gap-3">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="student-navigation"
            onClick={() => {
              setMenuOpen(true);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <time
            dateTime={today.toLocaleDateString('en-CA')}
            className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium whitespace-nowrap text-gray-600 shadow-md sm:pl-2"
          >
            <span className="hidden size-6.5 place-items-center text-gray-900 sm:grid">
              <Calendar className="size-4" aria-hidden="true" />
            </span>
            {formatToday(today)}
          </time>
          <span className="flex-1" />
          <div className="flex min-w-0 items-center gap-2 rounded-full bg-white p-1 shadow-md sm:pr-3">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tertiary text-sm font-semibold text-brand-navy"
            >
              {initials(profile?.name)}
            </span>
            <span className="min-w-0 max-sm:sr-only">
              <span className="block truncate text-xs font-semibold">{profile?.name}</span>
              <span className="block text-[11px] text-gray-600">Student</span>
            </span>
          </div>
        </header>
        <div className="space-y-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
