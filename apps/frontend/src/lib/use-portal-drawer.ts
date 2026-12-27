/** The navigation drawer that replaces the sidebar on phones and tablets, shared by all three portals. */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router';

interface PortalDrawerOptions {
  /** After navigation, focus the page's `h1[tabindex="-1"]` if it has one, not the main landmark. */
  focusHeading?: boolean;
}

/**
 * Closes on Escape, on navigation and at desktop width, and stops the page behind it from scrolling.
 * Focus goes to the new page after navigation, otherwise back to the menu button.
 */
export function usePortalDrawer({ focusHeading = false }: PortalDrawerOptions = {}) {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const wasMenuOpen = useRef(false);
  const focusPageAfterClose = useRef(false);
  const previousPathname = useRef(pathname);

  const focusPage = useCallback(() => {
    const heading = focusHeading
      ? mainRef.current?.querySelector<HTMLElement>('h1[tabindex="-1"]')
      : null;
    (heading ?? mainRef.current)?.focus();
  }, [focusHeading]);

  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    const drawerWasOpen = wasMenuOpen.current;
    focusPageAfterClose.current = drawerWasOpen;
    setMenuOpen(false);
    if (!drawerWasOpen) focusPage();
  }, [pathname, focusPage]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const desktopBreakpoint =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 64rem)') : undefined;
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      focusPageAfterClose.current = true;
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
      if (focusPageAfterClose.current) focusPage();
      else menuButtonRef.current?.focus();
      focusPageAfterClose.current = false;
      wasMenuOpen.current = false;
    }
  }, [menuOpen, focusPage]);

  return {
    menuOpen,
    openMenu: () => {
      setMenuOpen(true);
    },
    closeMenu: () => {
      setMenuOpen(false);
    },
    menuButtonRef,
    mainRef,
  };
}

function isVisible(element: HTMLElement, container: HTMLElement) {
  for (let current: HTMLElement | null = element; current; current = current.parentElement) {
    const style = window.getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (current === container) break;
  }
  return true;
}

/** For `onKeyDown` of an open drawer: Tab goes round inside it. */
export function keepFocusInside(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const container = event.currentTarget;
  const focusable = Array.from(
    container.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ).filter((element) => !element.closest('[hidden]') && isVisible(element, container));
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
