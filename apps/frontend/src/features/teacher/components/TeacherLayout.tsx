import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { CalendarDate } from '@/components/CalendarDate';
import { PortalSearch } from '@/components/PortalSearch';
import { useSession } from '@/features/auth/queries';
import { PATHS } from '@/lib/paths';
import { TeacherSidebar } from './TeacherSidebar';

export interface TeacherOutletContext {
  headerSlot: HTMLElement | null;
  setHeaderSlotActive: (active: boolean) => void;
}

export function TeacherLayout() {
  const profile = useSession();
  const location = useLocation();
  const previousPathname = useRef(location.pathname);
  const mainRef = useRef<HTMLElement>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [headerSlotActive, setHeaderSlotActive] = useState(false);

  useEffect(() => {
    if (previousPathname.current === location.pathname) return;
    previousPathname.current = location.pathname;
    mainRef.current?.focus();
  }, [location.pathname]);

  return (
    <div className="flex min-h-svh flex-col bg-white lg:flex-row">
      <TeacherSidebar />
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur lg:px-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <CalendarDate />
            <div
              ref={setHeaderSlot}
              className="flex w-full min-w-0 max-w-130 justify-self-center *:w-full"
            >
              {!headerSlotActive && (
                <PortalSearch
                  items={[
                    { label: 'My Deliveries', to: PATHS.teacher.deliveries, group: 'Teaching' },
                  ]}
                  placeholder="Search pages"
                />
              )}
            </div>
            <div
              role="group"
              aria-label={`${profile?.name ?? 'Teacher'}, teacher`}
              className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 shadow-sm sm:pr-3"
            >
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-coral-500 to-magenta-500 text-xs font-semibold text-white"
              >
                {profile?.name.trim().charAt(0).toUpperCase() ?? 'T'}
              </span>
              <div className="min-w-0 leading-tight max-sm:sr-only">
                <p className="truncate text-xs font-medium">{profile?.name ?? 'Teacher'}</p>
                <p className="text-[10px] text-gray-600">Teacher</p>
              </div>
            </div>
          </div>
        </header>
        <main
          ref={mainRef}
          tabIndex={-1}
          aria-label="Teacher portal"
          className="space-y-6 p-5 lg:p-8"
        >
          <Outlet context={{ headerSlot, setHeaderSlotActive } satisfies TeacherOutletContext} />
        </main>
      </div>
    </div>
  );
}
