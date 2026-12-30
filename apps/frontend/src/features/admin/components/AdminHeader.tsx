import type { RefObject } from 'react';
import { Menu } from 'lucide-react';
import { AccountMenu } from '@/components/AccountMenu';
import { CalendarDate } from '@/components/CalendarDate';
import { PortalIcon } from '@/components/PortalIcon';
import { PortalSearch, type ListSearch, type PortalSearchItem } from '@/components/PortalSearch';
import { PATHS } from '@/lib/paths';
import { ADMIN_EXTRA_ACTIONS, ADMIN_NAV } from '../nav';

const NAV_ITEMS = ADMIN_NAV.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label ?? 'Admin' })),
);

const QUICK_ACTIONS: PortalSearchItem[] = [
  ...NAV_ITEMS.flatMap(({ label, icon, children = [] }) =>
    children
      .filter((child) => child.action === 'create')
      .map((child) => ({ label: child.label, to: child.to, group: label, icon })),
  ),
  ...ADMIN_EXTRA_ACTIONS,
].map(({ icon, ...action }) => ({
  ...action,
  icon: <PortalIcon name={icon} />,
  keywords: 'new create add',
}));

const PAGES: PortalSearchItem[] = [
  ...NAV_ITEMS.map(({ label, to, group, icon, keywords }) => ({
    label,
    to,
    group,
    keywords,
    icon: <PortalIcon name={icon} />,
  })),
  ...QUICK_ACTIONS,
  {
    label: 'Change password',
    to: PATHS.changePassword,
    group: 'Account',
    icon: <PortalIcon name="resets" />,
  },
];

const LIST_SEARCHES: ListSearch[] = [
  { name: 'students', to: PATHS.admin.students, icon: <PortalIcon name="students" /> },
  { name: 'teachers', to: PATHS.admin.teachers, icon: <PortalIcon name="teachers" /> },
  { name: 'schools', to: PATHS.admin.schools, icon: <PortalIcon name="schools" /> },
  { name: 'courses', to: PATHS.admin.courses, icon: <PortalIcon name="courses" /> },
];

interface AdminHeaderProps {
  menuOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onMenuOpen: () => void;
}

export function AdminHeader({ menuOpen, menuButtonRef, onMenuOpen }: AdminHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="grid min-h-19 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 sm:px-5 lg:gap-4 lg:px-8 xl:grid-cols-[minmax(max-content,1fr)_minmax(280px,520px)_minmax(max-content,1fr)]">
        <div className="flex min-w-0 items-center gap-3">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="admin-navigation"
            onClick={onMenuOpen}
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-neutral-200 bg-white text-neutral-700 outline-none transition-colors hover:bg-neutral-100 focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none lg:hidden"
          >
            <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          {/* No room for it next to search on a phone. */}
          <div className="max-sm:hidden">
            <CalendarDate />
          </div>
        </div>
        <PortalSearch
          items={PAGES}
          quickActions={QUICK_ACTIONS}
          listSearches={LIST_SEARCHES}
          placeholder="Search or jump to a page"
          ariaLabel="Search or jump to a page"
          currentPageLabel="Current page"
          className="min-w-0 max-w-130 justify-self-center"
        />
        <div className="flex shrink-0 items-center justify-self-end">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
