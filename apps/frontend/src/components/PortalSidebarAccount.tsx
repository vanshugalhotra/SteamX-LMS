import { LogoutButton } from '@/features/auth/components/LogoutButton';
import { useSession } from '@/features/auth/queries';
import { cn } from '@/lib/utils';

export function PortalSidebarAccount({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const profile = useSession();

  if (compact) {
    return (
      <LogoutButton
        iconOnly
        className="mt-auto hidden size-9 place-items-center rounded-lg border-0 bg-primary-tint p-0 text-primary-dark hover:bg-primary-tint lg:grid"
      />
    );
  }

  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-white p-4 text-neutral-900 lg:mt-auto',
        className,
      )}
    >
      <p className="text-xs text-neutral-600">Signed in as</p>
      <p className="text-sm font-semibold">{profile?.name}</p>
      <p className="text-xs text-neutral-600 capitalize">{profile?.roleKey}</p>
      <LogoutButton className="mt-3 w-full" />
    </div>
  );
}
