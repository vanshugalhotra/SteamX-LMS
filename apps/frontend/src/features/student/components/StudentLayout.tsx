import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { Outlet, useLocation } from 'react-router';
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

function formatDateTime(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

function formatMonth(date: Date) {
  return date.toLocaleDateString('en-GB', { month: 'short' });
}

function formatWeekday(date: Date) {
  return date.toLocaleDateString('en-GB', { weekday: 'long' });
}

function formatLongDate(date: Date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function StudentLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const wasMenuOpen = useRef(false);
  const focusRouteAfterClose = useRef(false);
  const location = useLocation();
  const previousPathname = useRef(location.pathname);
  const profile = useSession();
  const today = new Date();

  function focusRouteContent() {
    const heading = mainRef.current?.querySelector<HTMLElement>('h1[tabindex="-1"]');
    (heading ?? mainRef.current)?.focus();
  }

  useEffect(() => {
    if (previousPathname.current === location.pathname) return;
    previousPathname.current = location.pathname;
    const drawerWasOpen = wasMenuOpen.current;
    focusRouteAfterClose.current = drawerWasOpen;
    setMenuOpen(false);
    if (!drawerWasOpen) focusRouteContent();
  }, [location.pathname]);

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
      if (focusRouteAfterClose.current) focusRouteContent();
      else menuButtonRef.current?.focus();
      focusRouteAfterClose.current = false;
      wasMenuOpen.current = false;
    }
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen || typeof window.matchMedia !== 'function') return;
    const desktopBreakpoint = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      focusRouteAfterClose.current = true;
      setMenuOpen(false);
    };
    desktopBreakpoint.addEventListener('change', closeOnDesktop);
    return () => {
      desktopBreakpoint.removeEventListener('change', closeOnDesktop);
    };
  }, [menuOpen]);

  return (
    <div className="flex min-h-svh bg-white">
      <a
        href="#student-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <StudentSidebar
        isOpen={menuOpen}
        onClose={() => {
          setMenuOpen(false);
        }}
        closeButtonRef={closeButtonRef}
      />
      <main
        ref={mainRef}
        id="student-main"
        tabIndex={-1}
        aria-label="Student portal"
        inert={menuOpen}
        className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-7"
      >
        <header className="sticky top-0 z-10 -mx-4 mb-1.5 flex min-h-11 items-center gap-2 bg-white/95 px-4 py-1 shadow-sm backdrop-blur sm:-mx-6 sm:gap-3 sm:px-6 lg:-mx-8 lg:px-8">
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
            dateTime={formatDateTime(today)}
            className="inline-flex min-w-0 items-center gap-2.5"
          >
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 grid-rows-[1fr_2px_1.2fr] overflow-hidden rounded-xl border border-gray-200 bg-white text-center shadow-sm"
            >
              <span className="grid place-items-center bg-brand-navy px-1 text-[9px] leading-none font-semibold tracking-wide text-white uppercase">
                {formatMonth(today)}
              </span>
              <span className="bg-linear-to-r from-brand-coral via-brand-tertiary to-brand-teal" />
              <span className="grid place-items-center text-lg leading-none font-bold text-brand-navy">
                {today.getDate()}
              </span>
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold text-brand-navy">
                {formatWeekday(today)}
              </span>
              <span className="block text-[11px] whitespace-nowrap text-gray-600">
                {formatLongDate(today)}
              </span>
            </span>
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
