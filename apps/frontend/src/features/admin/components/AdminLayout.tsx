import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { usePortalDrawer } from '@/lib/use-portal-drawer';
import { findNavItem } from '../nav';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar } from './AdminSidebar';

const APP_TITLE = 'SteamX LMS';

export function AdminLayout() {
  const { menuOpen, openMenu, closeMenu, menuButtonRef, mainRef } = usePortalDrawer();
  const location = useLocation();
  const section = findNavItem(location.pathname)?.label;

  useEffect(() => {
    document.title = section ? `${section} · ${APP_TITLE}` : APP_TITLE;
    return () => {
      document.title = APP_TITLE;
    };
  }, [section]);

  return (
    <div className="flex min-h-svh flex-col bg-white lg:flex-row">
      <a
        href="#admin-main"
        inert={menuOpen}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-brand-navy focus:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Skip to main content
      </a>
      <AdminSidebar isOpen={menuOpen} onClose={closeMenu} />
      <div id="admin-content" className="min-w-0 flex-1" inert={menuOpen}>
        <AdminHeader menuOpen={menuOpen} menuButtonRef={menuButtonRef} onMenuOpen={openMenu} />
        <main
          ref={mainRef}
          id="admin-main"
          tabIndex={-1}
          aria-label="Admin portal"
          className="space-y-6 p-5 lg:p-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
