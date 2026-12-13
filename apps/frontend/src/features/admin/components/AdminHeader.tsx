import { useEffect, type RefObject } from 'react';
import { Menu } from 'lucide-react';
import { useSession } from '@/features/auth/queries';
import { PortalSearch } from '@/components/PortalSearch';
import { CalendarDate } from '@/components/CalendarDate';
import { ADMIN_NAV } from '../nav';

interface AdminHeaderProps {
  slotRef: (el: HTMLDivElement | null) => void;
  hasHeaderSlot: boolean;
  menuOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onMenuOpen: () => void;
}

export function AdminHeader({
  slotRef,
  hasHeaderSlot,
  menuOpen,
  menuButtonRef,
  onMenuOpen,
}: AdminHeaderProps) {
  const profile = useSession();
  const avatarInitial = profile?.name.trim().charAt(0).toUpperCase();

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const localSearch = document.querySelector<HTMLInputElement>(
          '[data-admin-header-slot] input[type="search"]',
        );
        if (localSearch) localSearch.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => {
      window.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  const searchItems = ADMIN_NAV.flatMap((group) =>
    group.items.flatMap((item) => {
      const parent = item.to
        ? [{ label: item.label, to: item.to, group: group.label ?? 'Admin' }]
        : [];
      const children =
        item.children?.map((child) => ({
          label: child.label,
          to: child.to,
          group: item.label,
        })) ?? [];
      return [...parent, ...children];
    }),
  );

  return (
    <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="grid min-h-19 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 sm:px-5 lg:gap-4 lg:px-8 2xl:grid-cols-[minmax(0,1fr)_minmax(280px,520px)_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="admin-navigation"
            onClick={onMenuOpen}
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
          >
            <Menu className="size-4" aria-hidden="true" />
          </button>
          <CalendarDate />
        </div>
        <div
          ref={slotRef}
          data-admin-header-slot
          className="flex w-full min-w-0 max-w-130 justify-self-center *:w-full [&>label]:max-w-none"
        >
          {!hasHeaderSlot && (
            <PortalSearch
              items={searchItems}
              placeholder="Search pages"
              className="max-w-130"
            />
          )}
        </div>
        <div
          role="group"
          aria-label={`${profile?.name ?? 'Admin'}, ${profile?.roleKey ?? 'admin'}`}
          className="flex min-w-0 shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 shadow-sm sm:pr-3 2xl:justify-self-end"
        >
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-coral-500 to-magenta-500 text-xs font-semibold text-white"
          >
            {avatarInitial ?? 'A'}
          </span>
          <div className="min-w-0 leading-tight max-sm:sr-only">
            <p className="truncate text-xs font-medium">{profile?.name ?? 'Admin'}</p>
            <p className="text-[10px] text-gray-600 capitalize">{profile?.roleKey ?? 'admin'}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
