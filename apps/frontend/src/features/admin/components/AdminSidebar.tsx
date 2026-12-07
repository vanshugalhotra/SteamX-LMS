import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronDown, ChevronLeft, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { cn } from '@/lib/utils';
import { ADMIN_NAV, type NavChild, type NavItem, type NavTone } from '../nav';

const itemClass =
  'flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium outline-none transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-4 focus-visible:ring-ring/40';

const iconToneClasses: Record<NavTone, string> = {
  yellow: 'bg-yellow-100 text-yellow-900',
  teal: 'bg-teal-100 text-brand-active-ink',
  coral: 'bg-coral-100 text-coral-700',
  magenta: 'bg-magenta-100 text-magenta-800',
  gray: 'bg-gray-100 text-gray-700',
  purple: 'bg-purple-100 text-purple-800',
  pink: 'bg-pink-100 text-pink-800',
};

const compactIconShadows: Record<NavTone, string> = {
  yellow: 'lg:drop-shadow-[1px_1px_0_#facc15]',
  teal: 'lg:drop-shadow-[1px_1px_0_#2dd4bf]',
  coral: 'lg:drop-shadow-[1px_1px_0_#fb7185]',
  magenta: 'lg:drop-shadow-[1px_1px_0_#d946ef]',
  gray: 'lg:drop-shadow-[1px_1px_0_#9ca3af]',
  purple: 'lg:drop-shadow-[1px_1px_0_#a78bfa]',
  pink: 'lg:drop-shadow-[1px_1px_0_#f472b6]',
};

function NavigationIcon({
  icon: Icon,
  tone,
  size = 'regular',
  compact = false,
  className,
  iconClassName,
}: {
  icon: NavItem['icon'];
  tone: NavTone;
  size?: 'regular' | 'compact';
  compact?: boolean;
  className?: string;
  iconClassName?: string;
}) {
  const childIcon = size === 'compact';
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center ring-1 ring-inset ring-black/5',
        childIcon ? 'size-6 rounded-lg' : 'size-8 rounded-xl',
        iconToneClasses[tone],
        compact &&
          !childIcon &&
          'lg:size-12 lg:rounded-2xl lg:bg-transparent lg:text-brand-navy lg:ring-0',
        className,
      )}
    >
      <Icon
        className={cn(
          childIcon ? 'size-3.5' : 'size-4',
          compact && !childIcon && ['lg:size-6 lg:text-brand-navy', compactIconShadows[tone]],
          iconClassName,
        )}
      />
    </span>
  );
}

function matches(pathname: string, to?: string) {
  return to !== undefined && (pathname === to || pathname.startsWith(`${to}/`));
}

/** An item is active on its own path, its children's paths and their sub-paths. */
function isItemActive(pathname: string, item: NavItem) {
  return (
    matches(pathname, item.to) || (item.children?.some((c) => matches(pathname, c.to)) ?? false)
  );
}

/** The most specific child wins, so /schools/new highlights "Add school", not "All schools". */
function activeChild(pathname: string, children: NavChild[]) {
  return children
    .filter((c) => matches(pathname, c.to))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

function SidebarItem({
  item,
  pathname,
  compact,
}: {
  item: NavItem;
  pathname: string;
  compact: boolean;
}) {
  const Icon = item.icon;
  const active = isItemActive(pathname, item);
  const [open, setOpen] = useState(false);
  const expanded = active || open;

  if (!item.to) {
    return (
      <span
        aria-disabled="true"
        title={compact ? item.label : undefined}
        className={cn(
          itemClass,
          'cursor-default text-gray-900',
          compact && 'lg:min-h-14 lg:justify-center lg:gap-0 lg:px-1 lg:py-1',
        )}
      >
        <NavigationIcon icon={Icon} tone={item.tone} compact={compact} />
        <span className={cn(compact && 'lg:sr-only')}>{item.label}</span>
      </span>
    );
  }

  const current = item.children ? activeChild(pathname, item.children) : undefined;
  const panelId = `admin-nav-sub-${item.label.toLowerCase().replaceAll(' ', '-')}`;

  return (
    <div>
      <div className="flex items-center">
        <Link
          to={item.to}
          title={compact ? item.label : undefined}
          className={cn(
            itemClass,
            'flex-1',
            'group relative',
            compact &&
              'lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-2xl lg:px-1 lg:py-1 lg:before:hidden',
            active
              ? 'bg-brand-chip font-semibold text-brand-navy shadow-sm before:absolute before:inset-y-2 before:-left-4 before:w-1 before:rounded-r-full before:bg-linear-to-b before:from-amber-400 before:via-pink-500 before:to-cyan-400'
              : 'text-gray-600 hover:bg-teal-100 hover:text-teal-900',
            compact && active && 'lg:bg-purple-50',
          )}
          aria-current={active && !current ? 'page' : undefined}
        >
          <NavigationIcon
            icon={Icon}
            tone={item.tone}
            compact={compact}
            className={cn(active && !compact && 'shadow-inner')}
            iconClassName="transition-transform motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110"
          />
          <span className={cn(compact && 'lg:sr-only')}>{item.label}</span>
        </Link>
        {item.children && (
          <button
            type="button"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label}`}
            aria-expanded={expanded}
            aria-controls={panelId}
            disabled={active}
            onClick={() => {
              setOpen(!expanded);
            }}
            className={cn(
              'ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-gray-600 outline-none hover:bg-gray-100 focus-visible:ring-4 focus-visible:ring-ring/40 disabled:opacity-40',
              compact && 'lg:hidden',
            )}
          >
            <ChevronDown
              className={cn(
                'size-3.5 transition-transform motion-reduce:transition-none',
                !expanded && '-rotate-90',
                compact && 'lg:hidden',
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {item.children && (
        <ul
          id={panelId}
          hidden={!expanded}
          className={cn(
            'mt-1 mb-1 ml-6 space-y-0.5 border-l border-gray-200 pl-3',
            compact && 'lg:hidden',
          )}
        >
          {item.children.map((child) => {
            const isCurrent = current?.to === child.to;
            return (
              <li key={child.to}>
                <Link
                  to={child.to}
                  title={compact ? child.label : undefined}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'group relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] outline-none transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-4 focus-visible:ring-ring/40',
                    compact && 'lg:justify-center lg:px-1',
                    isCurrent
                      ? 'font-semibold text-brand-navy'
                      : 'text-gray-600 hover:bg-brand-chip hover:text-brand-navy',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute -left-4 top-1/2 z-10 size-2 -translate-y-1/2 rounded-full border-2 border-gray-200 bg-white transition-colors group-hover:border-gray-500',
                      compact && 'lg:hidden',
                      isCurrent &&
                        'size-3 border-0 bg-linear-to-r from-cyan-400 via-purple-500 to-coral-500 shadow-[0_0_0_1px_white]',
                    )}
                  />
                  {compact && (
                    <NavigationIcon
                      icon={child.icon}
                      tone={child.tone}
                      size="compact"
                      className="hidden lg:grid"
                    />
                  )}
                  <span className={cn('min-w-0 flex-1', compact && 'lg:sr-only')}>
                    {child.label}
                  </span>
                  {child.action === 'create' && (
                    <span
                      aria-hidden="true"
                      className="grid size-5 shrink-0 place-items-center rounded-md border border-dashed border-gray-300 text-xs leading-none text-gray-500 transition-colors group-hover:border-coral-500 group-hover:text-coral-700"
                    >
                      +
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface AdminSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AdminSidebar({ isOpen, onClose }: AdminSidebarProps) {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [compact, setCompact] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [isOpen]);

  function keepFocusInDrawer(event: ReactKeyboardEvent<HTMLElement>) {
    if (!isOpen || event.key !== 'Tab') return;
    const isVisible = (element: HTMLElement) => {
      for (
        let ancestor: HTMLElement | null = element;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const style = window.getComputedStyle(ancestor);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (ancestor === event.currentTarget) break;
      }
      return true;
    };
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
    ).filter((element) => !element.closest('[hidden]') && isVisible(element));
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

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
        id="admin-navigation"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Admin navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-gray-200 bg-white shadow-xl transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:h-svh lg:w-72 lg:shrink-0 lg:translate-x-0 lg:visible lg:shadow-none',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          compact && 'lg:w-21',
        )}
      >
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto scrollbar-thin [scrollbar-color:#9ca3af_transparent] p-3 lg:p-4',
            compact && 'lg:px-0',
          )}
        >
          <div
            className={cn(
              'flex min-h-19 items-center justify-between gap-2',
              compact && 'lg:justify-center',
            )}
          >
            <Logo
              accent="teal"
              variant="compact"
              markClassName="transition-transform duration-300 ease-out motion-safe:group-hover:rotate-12 motion-reduce:transition-none"
              className={cn(
                'group min-w-0 overflow-hidden',
                compact &&
                  'lg:w-11 lg:justify-center lg:[&>img:first-child]:size-11 lg:[&>img+img]:hidden',
                'lg:[&>img+img]:w-44',
              )}
            />
            <div className={cn('flex shrink-0 items-center gap-2', compact && 'lg:hidden')}>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close menu"
                onClick={onClose}
                className="grid size-9 shrink-0 place-items-center rounded-lg text-gray-900 outline-none hover:bg-gray-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <nav
            id="admin-navigation-list"
            aria-label="Admin"
            className={cn('flex flex-col gap-1.5 pb-1 lg:mt-1', compact && 'lg:gap-1')}
          >
            {ADMIN_NAV.map((group) => {
              const hasCurrent = group.items.some((item) => isItemActive(pathname, item));
              // Keep the current section visible on desktop.
              const isCollapsed = !hasCurrent && collapsed.has(group.id);
              const panelId = `admin-nav-${group.id}`;

              return (
                <div
                  key={group.id}
                  className={cn(
                    group.label && 'lg:mt-4',
                    compact && group.label && 'lg:border-t lg:border-gray-200 lg:pt-2',
                  )}
                >
                  {group.label && (
                    <>
                      <p className="px-3 pt-2.5 pb-1 text-xs font-bold text-brand-navy lg:hidden">
                        {group.label}
                      </p>
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        aria-controls={panelId}
                        disabled={hasCurrent}
                        onClick={() => {
                          toggle(group.id);
                        }}
                        className={cn(
                          'hidden w-full items-center justify-between rounded-lg px-3 pt-2.5 pb-1 text-xs font-bold text-brand-navy outline-none focus-visible:ring-4 focus-visible:ring-ring/40 lg:flex',
                          compact && 'lg:justify-center lg:px-1',
                        )}
                      >
                        <span className={cn(compact && 'lg:sr-only')}>{group.label}</span>
                        <span className="mx-2 h-px flex-1 bg-gray-200" aria-hidden="true" />
                        <ChevronDown
                          className={cn(
                            'size-3 transition-transform motion-reduce:transition-none',
                            isCollapsed && '-rotate-90',
                            compact && 'lg:hidden',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </>
                  )}
                  <div
                    id={panelId}
                    className={cn('flex flex-col gap-0.5', isCollapsed && 'lg:hidden')}
                  >
                    {group.items.map((item) => (
                      <SidebarItem
                        key={item.label}
                        item={item}
                        pathname={pathname}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
        <div
          role="group"
          aria-label="Admin account actions"
          className={cn('shrink-0 p-3 lg:p-4', compact && 'lg:px-0 lg:py-3')}
        >
          {compact ? (
            <LogoutButton iconOnly className="mx-auto hidden lg:grid" />
          ) : (
            <PortalSidebarAccount className="mt-0 hidden rounded-2xl lg:block" />
          )}
          <LogoutButton className="w-full lg:hidden" />
        </div>
        <button
          type="button"
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact}
          aria-controls="admin-navigation-list"
          title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => {
            setCompact((value) => !value);
          }}
          className="absolute top-9 right-0 z-40 hidden size-7 translate-x-1/2 place-items-center rounded-full border border-gray-200 bg-white text-brand-navy shadow-md outline-none transition-colors hover:border-brand-coral hover:text-brand-coral focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid"
        >
          <ChevronLeft
            className={cn('size-3.5 transition-transform', compact && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </aside>
    </>
  );
}
