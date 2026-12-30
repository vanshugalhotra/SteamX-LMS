import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSignOut } from '../use-sign-out';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/spinner';

interface LogoutButtonProps {
  className?: string;
  iconOnly?: boolean;
}

export function LogoutButton({ className, iconOnly = false }: LogoutButtonProps) {
  const { signOut, isPending, dialog } = useSignOut();
  return (
    <>
      <Button
        variant="ghost"
        aria-label={iconOnly ? 'Sign out' : undefined}
        className={cn(
          'bg-danger-tint text-danger-ink hover:bg-danger hover:text-white',
          iconOnly && 'size-11 p-0',
          className,
        )}
        disabled={isPending}
        onClick={signOut}
      >
        {isPending ? (
          <>
            <Spinner />
            <span className={cn(iconOnly && 'sr-only')}>Signing out…</span>
          </>
        ) : (
          <>
            <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span className={cn(iconOnly && 'sr-only')}>Sign out</span>
          </>
        )}
      </Button>
      {dialog}
    </>
  );
}
