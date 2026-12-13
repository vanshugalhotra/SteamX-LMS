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
        className="mt-auto hidden size-9 place-items-center rounded-xl border-0 bg-coral-500 p-0 text-brand-navy shadow-md hover:bg-coral-500 lg:grid"
      />
    );
  }

  return (
    <div className={cn('rounded-3xl bg-coral-500 p-4 text-brand-navy lg:mt-auto', className)}>
      <p className="text-[11px]">Signed in as</p>
      <p className="text-sm font-semibold">{profile?.name}</p>
      <p className="text-[11px] capitalize">{profile?.roleKey}</p>
      <LogoutButton className="mt-3 w-full" />
    </div>
  );
}
