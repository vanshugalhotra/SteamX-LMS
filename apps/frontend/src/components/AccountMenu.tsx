import { Menu } from '@base-ui/react/menu';
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { useSession } from '@/features/auth/queries';
import { useSignOut } from '@/features/auth/use-sign-out';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';

const itemClass =
  'flex h-10 cursor-default items-center gap-2 rounded-md px-3 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-primary-tint';

export function AccountMenu() {
  const profile = useSession();
  const navigate = useNavigate();
  const returnState = useReturnState();
  const { signOut, isPending, dialog } = useSignOut();
  const name = profile?.name ?? 'Account';

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          type="button"
          aria-label={`Account: ${name}`}
          className="group flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg px-1 text-left text-neutral-900 outline-none transition-colors hover:bg-neutral-100 focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none data-popup-open:bg-neutral-100 sm:px-2 sm:py-1"
        >
          <AvatarInitial name={name} colorId={profile?.id} />
          <span className="max-w-40 min-w-0 max-sm:hidden">
            <span className="block truncate text-sm leading-tight font-semibold">{name}</span>
            <span className="block text-xs leading-tight text-neutral-600 capitalize">
              {profile?.roleKey}
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-neutral-500 transition-transform group-data-popup-open:rotate-180 motion-reduce:transition-none max-sm:hidden"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
            <Menu.Popup className="max-w-72 min-w-56 rounded-lg border border-border bg-white p-1 text-neutral-800 shadow-overlay outline-none">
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
                <KeyRound
                  className="size-4 text-neutral-500"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                Change password
              </Menu.Item>
              <Menu.Item
                className={cn(itemClass, 'text-danger-ink data-highlighted:bg-danger-tint')}
                disabled={isPending}
                onClick={signOut}
              >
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
