import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLogout } from '../queries';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/spinner';

interface LogoutButtonProps {
  className?: string;
  iconOnly?: boolean;
}

export function LogoutButton({ className, iconOnly = false }: LogoutButtonProps) {
  const logout = useLogout();
  return (
    <Button
      variant="secondary"
      aria-label={iconOnly ? 'Sign out' : undefined}
      className={cn(iconOnly && 'size-11 p-0', className)}
      disabled={logout.isPending}
      onClick={() => {
        logout.mutate();
      }}
    >
      {logout.isPending ? (
        <>
          <Spinner />
          <span className={cn(iconOnly && 'sr-only')}>Signing out…</span>
        </>
      ) : (
        <>
          {iconOnly && <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          <span className={cn(iconOnly && 'sr-only')}>Sign out</span>
        </>
      )}
    </Button>
  );
}
