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
      variant="neo"
      aria-label={iconOnly ? 'Sign out' : undefined}
      className={cn(
        'border-0 bg-white text-gray-900 shadow-md hover:bg-gray-100 hover:translate-0',
        iconOnly && 'size-9 p-0',
        className,
      )}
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
          {iconOnly && <LogOut className="size-4" aria-hidden="true" />}
          <span className={cn(iconOnly && 'sr-only')}>Sign out</span>
        </>
      )}
    </Button>
  );
}
