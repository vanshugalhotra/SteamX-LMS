import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { cn } from '@/lib/utils';

/**
 * React Router numbers this tab's in-app history entries from 0. `history.length` would also count
 * other sites, so Back could leave the app.
 */
function hasPreviousPage() {
  const state = window.history.state as { idx?: number } | null;
  return (state?.idx ?? 0) > 0;
}

interface BackButtonProps {
  /** Where Back goes after a direct link, when there is no earlier page in the app. */
  fallbackPath: string;
  /** Borderless icon, for the start of a breadcrumb row. */
  iconOnly?: boolean;
}

/** Back to the last page the user was on, with its filters. */
export function BackButton({ fallbackPath, iconOnly = false }: BackButtonProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (pathname === fallbackPath && !hasPreviousPage()) return null;

  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => {
        if (hasPreviousPage()) void navigate(-1);
        else void navigate(fallbackPath, { replace: true });
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-ring/40',
        iconOnly
          ? 'size-8 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
          : 'h-9 min-w-9 gap-1.5 border border-gray-200 bg-white text-sm font-medium text-brand-navy hover:bg-gray-50 sm:px-3',
      )}
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      {!iconOnly && <span className="max-sm:hidden">Back</span>}
    </button>
  );
}
