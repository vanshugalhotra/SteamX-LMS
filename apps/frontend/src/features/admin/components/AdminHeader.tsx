import { useEffect, useState, type RefObject } from 'react';
import { Menu } from 'lucide-react';
import { useSession } from '@/features/auth/queries';

interface AdminHeaderProps {
  slotRef: (el: HTMLDivElement | null) => void;
  menuOpen: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onMenuOpen: () => void;
}

function localDateValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

export function AdminHeader({ slotRef, menuOpen, menuButtonRef, onMenuOpen }: AdminHeaderProps) {
  const profile = useSession();
  const [today, setToday] = useState(() => new Date());
  const avatarInitial = profile?.name.trim().charAt(0).toUpperCase();

  useEffect(() => {
    const interval = window.setInterval(() => {
      setToday(new Date());
    }, 60_000);
    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const fullDate = today.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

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
          <time
            dateTime={localDateValue(today)}
            aria-label={fullDate}
            className="flex min-w-0 items-center gap-3"
          >
            <span className="flex h-12 w-11 shrink-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-center shadow-sm">
              <span className="grid h-3.75 place-items-center bg-brand-navy px-1 text-[9px] leading-none font-semibold tracking-wide text-white uppercase">
                {today.toLocaleDateString('en-GB', { month: 'short' })}
              </span>
              <span className="h-0.75 bg-linear-to-r from-amber-400 via-pink-500 to-cyan-400" />
              <span className="grid flex-1 place-items-center text-[19px] leading-none font-bold tracking-tight text-brand-navy">
                {today.getDate()}
              </span>
            </span>
            <span className="hidden min-w-0 leading-tight sm:block">
              <span className="block text-xs font-semibold text-brand-navy">
                {today.toLocaleDateString('en-GB', { weekday: 'long' })}
              </span>
              <span className="block truncate text-[11px] text-gray-600">
                {today.toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </span>
          </time>
        </div>
        <div
          ref={slotRef}
          className="flex w-full min-w-0 max-w-130 justify-self-center *:w-full [&>label]:max-w-none"
        />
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
