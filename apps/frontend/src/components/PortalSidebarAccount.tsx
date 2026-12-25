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
    return <LogoutButton iconOnly className="mx-auto mt-auto hidden lg:grid" />;
  }

  return (
    <div className={cn('flex items-center justify-between gap-3 text-neutral-900', className)}>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold" title={profile?.name}>
          {profile?.name}
        </p>
        <p className="truncate text-xs text-neutral-600 capitalize">{profile?.roleKey}</p>
      </div>
      <LogoutButton size="sm" />
    </div>
  );
}
