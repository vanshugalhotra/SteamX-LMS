import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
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

export function StudentLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasMenuOpen = useRef(false);
  const profile = useSession();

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
        <header className="mb-5 flex min-h-11 items-center gap-3">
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
          <span className="flex-1" />
          <div className="flex min-w-0 items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 shadow-md">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tertiary text-sm font-semibold text-brand-navy"
            >
              {initials(profile?.name)}
            </span>
            <span className="min-w-0">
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
