import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PortalSidebarAccount } from '@/components/PortalSidebarAccount';
import { navActiveClass, navIdleClass, navItemClass } from '@/components/portalNavStyles';
import { LogoutButton } from '@/features/auth/components/LogoutButton';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { keepFocusInside } from '@/lib/use-portal-drawer';
import { cn } from '@/lib/utils';
import { useTeacherDashboardToGrade } from '../dashboard/queries';

const MAX_DELIVERIES = 8;

const NAV_ITEMS: { label: string; to: string; icon: IconName }[] = [
  { label: 'Dashboard', to: PATHS.teacher.dashboard, icon: 'dashboard' },
  { label: 'My deliveries', to: PATHS.teacher.deliveries, icon: 'deliveries' },
  { label: 'Assignments', to: PATHS.teacher.assignments, icon: 'assignments' },
];

const isInside = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

const subItemClass =
  'block rounded-lg px-2.5 py-1.5 text-[13px] outline-none transition-colors motion-reduce:transition-none focus-visible:ring-4 focus-visible:ring-ring/40';
const subItemIdleClass = 'text-gray-600 hover:bg-brand-chip hover:text-brand-navy';

function DeliveryLinks({ deliveries, pathname }: { deliveries: Delivery[]; pathname: string }) {
  return (
    <ul className="mt-1 mb-1 ml-6 space-y-0.5 border-l border-gray-200 pl-3">
      {deliveries.slice(0, MAX_DELIVERIES).map(({ id, label, course }) => {
        const active = isInside(pathname, PATHS.teacher.delivery(id));
        return (
          <li key={id}>
            <Link
              to={PATHS.teacher.delivery(id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                subItemClass,
                active ? 'bg-brand-chip font-semibold text-brand-navy' : subItemIdleClass,
              )}
            >
              <span className="block truncate">{label}</span>{' '}
              <span className="block truncate text-xs font-normal text-gray-600">
                {course.title}
              </span>
            </Link>
          </li>
        );
      })}
      {deliveries.length > MAX_DELIVERIES && (
        <li>
          <Link to={PATHS.teacher.deliveries} className={cn(subItemClass, subItemIdleClass)}>
            All deliveries
          </Link>
        </li>
      )}
    </ul>
  );
}

interface TeacherSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  /** Active deliveries. Empty while they load or when that failed. */
  deliveries: Delivery[];
}

export function TeacherSidebar({ isOpen, onClose, deliveries }: TeacherSidebarProps) {
  const { pathname } = useLocation();
  // Not remembered: a collapsed menu hides the deliveries.
  const [compact, setCompact] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const toGrade = useTeacherDashboardToGrade().data?.total ?? 0;
  const isDeliveryListed = deliveries
    .slice(0, MAX_DELIVERIES)
    .some(({ id }) => isInside(pathname, PATHS.teacher.delivery(id)));

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [isOpen]);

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
        onKeyDown={isOpen ? keepFocusInside : undefined}
        id="teacher-navigation"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Teacher navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-gray-200 bg-white transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:visible lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          compact && 'lg:w-21',
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 [scrollbar-color:var(--color-gray-400)_transparent] scrollbar-thin">
          <div className="flex items-center justify-between gap-3 lg:pt-2">
            <Link
              to={PATHS.teacher.dashboard}
              aria-label="Teacher home"
              onClick={onClose}
              className={cn(compact && 'lg:mx-auto')}
            >
              <Logo collapsed={compact} />
            </Link>
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Close menu"
              onClick={onClose}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-gray-900 outline-none hover:bg-gray-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Teacher" className="flex flex-col gap-1 lg:mt-2">
            {NAV_ITEMS.map(({ label, to, icon }) => {
              const active = isInside(pathname, to);
              const isDeliveries = to === PATHS.teacher.deliveries;
              return (
                <div key={to}>
                  <Link
                    to={to}
                    title={compact ? label : undefined}
                    // The delivery's own link is the current page when it is listed below.
                    aria-current={
                      active && !(isDeliveries && isDeliveryListed) ? 'page' : undefined
                    }
                    onClick={onClose}
                    className={cn(
                      navItemClass,
                      compact &&
                        'lg:mx-auto lg:size-14 lg:min-h-14 lg:justify-center lg:gap-0 lg:rounded-xl lg:px-0 lg:py-0 lg:before:hidden',
                      active ? navActiveClass : navIdleClass,
                    )}
                  >
                    <PortalIcon name={icon} />
                    <span className={cn(compact && 'lg:sr-only')}>{label}</span>
                    {to === PATHS.teacher.assignments && toGrade > 0 && (
                      <span
                        className={cn(
                          'ml-auto rounded-full bg-coral-100 px-2 py-0.5 text-xs font-semibold text-brand-navy',
                          compact && 'lg:sr-only',
                        )}
                      >
                        <span aria-hidden="true">{toGrade.toLocaleString()}</span>
                        <span className="sr-only">{toGrade.toLocaleString()} to grade</span>
                      </span>
                    )}
                  </Link>
                  {isDeliveries && deliveries.length > 0 && (
                    <div className={cn(compact && 'lg:hidden')}>
                      <DeliveryLinks deliveries={deliveries} pathname={pathname} />
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
        <div className={cn('shrink-0 border-t border-border p-4', compact && 'lg:px-0')}>
          <PortalSidebarAccount compact={compact} className="hidden lg:flex" />
          <LogoutButton className="w-full lg:hidden" />
        </div>
        <button
          type="button"
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact}
          onClick={() => {
            setCompact((value) => !value);
          }}
          className="absolute top-9 -right-3.5 z-50 hidden size-7 place-items-center rounded-full border border-gray-200 bg-white text-brand-navy shadow-md outline-none transition-colors hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid"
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
