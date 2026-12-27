import { Menu } from '@base-ui/react/menu';
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useSession } from '@/features/auth/queries';
import { useSignOut } from '@/features/auth/use-sign-out';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';

const itemClass =
  'flex h-10 cursor-default items-center gap-2 rounded-md px-3 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-neutral-100';

export function AccountMenu() {
  const profile = useSession();
  const navigate = useNavigate();
  const returnState = useReturnState();
  const { signOut, isPending, dialog } = useSignOut();
  const name = profile?.name ?? 'Admin';

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          type="button"
          aria-label={`Account: ${name}`}
          className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 bg-white p-1 text-left text-brand-navy shadow-sm outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 data-popup-open:bg-gray-50 sm:pr-3"
        >
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-coral-500 text-xs font-semibold text-brand-navy"
          >
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 leading-tight max-sm:hidden">
            <span className="block truncate text-xs font-semibold">{name}</span>
            <span className="block text-[10px] text-brand-navy/70 capitalize">
              {profile?.roleKey ?? 'admin'}
            </span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 max-sm:hidden" aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-50">
            <Menu.Popup className="max-w-72 min-w-52 rounded-lg border border-border bg-white p-1 text-neutral-800 shadow-overlay outline-none">
              <div className="mb-1 border-b border-border px-3 py-2">
                <p className="truncate text-sm font-semibold">{name}</p>
                <p className="truncate text-xs text-neutral-600">{profile?.steamxId}</p>
              </div>
              <Menu.Item
                className={itemClass}
                onClick={() => {
                  void navigate(PATHS.changePassword, { state: returnState });
                }}
              >
                <KeyRound className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Change password
              </Menu.Item>
              <Menu.Item className={itemClass} disabled={isPending} onClick={signOut}>
                <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Sign out
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {dialog}
    </>
  );
}
