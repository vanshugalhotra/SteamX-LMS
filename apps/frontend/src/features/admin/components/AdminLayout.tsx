import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';

export interface AdminOutletContext {
  headerSlot: HTMLElement | null;
  setHeaderSlotActive: (active: boolean) => void;
}

export function AdminLayout() {
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [headerSlotActive, setHeaderSlotActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const wasMenuOpen = useRef(false);
  const focusRouteAfterClose = useRef(false);
  const location = useLocation();
  const previousPathname = useRef(location.pathname);

  useEffect(() => {
    if (previousPathname.current === location.pathname) return;
    previousPathname.current = location.pathname;
    const drawerWasOpen = wasMenuOpen.current;
    focusRouteAfterClose.current = drawerWasOpen;
    setMenuOpen(false);
    if (!drawerWasOpen) mainRef.current?.focus();
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const desktopBreakpoint =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 64rem)') : undefined;
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      focusRouteAfterClose.current = true;
      setMenuOpen(false);
    };

    document.addEventListener('keydown', closeOnEscape);
    desktopBreakpoint?.addEventListener('change', closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
      desktopBreakpoint?.removeEventListener('change', closeOnDesktop);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      wasMenuOpen.current = true;
    } else if (wasMenuOpen.current) {
      if (focusRouteAfterClose.current) mainRef.current?.focus();
      else menuButtonRef.current?.focus();
      focusRouteAfterClose.current = false;
      wasMenuOpen.current = false;
    }
  }, [menuOpen]);

  return (
    <div className="flex min-h-svh flex-col bg-white lg:flex-row">
      <a
        href="#admin-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <AdminSidebar
        isOpen={menuOpen}
        onClose={() => {
          setMenuOpen(false);
        }}
      />
      <div id="admin-content" className="min-w-0 flex-1" inert={menuOpen}>
        <AdminHeader
          slotRef={setHeaderSlot}
          hasHeaderSlot={headerSlotActive}
          menuOpen={menuOpen}
          menuButtonRef={menuButtonRef}
          onMenuOpen={() => {
            setMenuOpen(true);
          }}
        />
        <main
          ref={mainRef}
          id="admin-main"
          tabIndex={-1}
          aria-label="Admin portal"
          className="space-y-6 p-5 lg:p-8"
        >
          <Outlet
            context={{ headerSlot, setHeaderSlotActive } satisfies AdminOutletContext}
          />
        </main>
      </div>
    </div>
  );
}
