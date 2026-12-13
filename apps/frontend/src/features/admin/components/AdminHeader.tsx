import { useEffect, type RefObject } from 'react';
import { Bell, Menu } from 'lucide-react';
import { useSession } from '@/features/auth/queries';
import { PortalSearch } from '@/components/PortalSearch';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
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
      const iconName: Partial<Record<string, IconName>> = {
        Dashboard: 'dashboard',
        Schools: 'schools',
        Teachers: 'teachers',
        Students: 'students',
        Admins: 'admins',
        'Credential Resets': 'resets',
        'Courses & Lessons': 'courses',
        'Asset Library': 'assets',
        Deliveries: 'deliveries',
        Assignments: 'assignments',
        Subscriptions: 'subscriptions',
      };
      const itemIconName = iconName[item.label];
      const icon = itemIconName ? <PortalIcon name={itemIconName} /> : undefined;
      const parent = item.to
        ? [{ label: item.label, to: item.to, group: group.label ?? 'Admin', icon }]
        : [];
      const children =
        item.children?.map((child) => ({
          label: child.label,
          to: child.to,
          group: item.label,
          icon: itemIconName ? <PortalIcon name={itemIconName} /> : undefined,
        })) ?? [];
      return [...parent, ...children];
    }),
  );

  const adminQuickIcon: Partial<Record<string, IconName>> = {
    Schools: 'schools',
    Teachers: 'teachers',
    Students: 'students',
  };
  const quickActions = ADMIN_NAV.flatMap((group) =>
    group.items.flatMap((item) =>
      (item.children ?? [])
        .filter((child) => child.action === 'create')
        .map((child) => ({
          label: child.label,
          to: child.to,
          group: item.label,
          icon: <PortalIcon name={adminQuickIcon[item.label] ?? 'dashboard'} />,
        })),
    ),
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
              quickActions={quickActions}
              placeholder="Search or jump to a page"
              ariaLabel="Search or jump to a page"
              className="max-w-130"
            />
          )}
        </div>
        <div className="flex shrink-0 items-center justify-self-end gap-2.5 2xl:gap-3">
          <button
            type="button"
            aria-label="Notifications"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-gray-200 bg-white text-brand-navy outline-none hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            <Bell className="size-4.5" aria-hidden="true" />
          </button>
          <div
            role="group"
            aria-label={`${profile?.name ?? 'Admin'}, ${profile?.roleKey ?? 'admin'}`}
            className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 pr-3 text-brand-navy shadow-sm"
          >
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-500 text-xs font-semibold text-brand-navy"
            >
              {avatarInitial ?? 'A'}
            </span>
            <div className="min-w-0 leading-tight max-sm:sr-only">
              <p className="truncate text-xs font-semibold text-brand-navy">
                {profile?.name ?? 'Admin'}
              </p>
              <p className="text-[10px] text-brand-navy/70 capitalize">
                {profile?.roleKey ?? 'admin'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
