import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';

/**
 * React Router numbers this tab's in-app history entries from 0. `history.length` would also count
 * other sites, so Back could leave the app.
 */
function hasPreviousPage() {
  const state = window.history.state as { idx?: number } | null;
  return (state?.idx ?? 0) > 0;
}

/** Portal header Back: the last page the user was on, or the dashboard after a direct link. */
export function BackButton({ dashboardPath }: { dashboardPath: string }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (pathname === dashboardPath && !hasPreviousPage()) return null;

  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => {
        if (hasPreviousPage()) void navigate(-1);
        else void navigate(dashboardPath, { replace: true });
      }}
      className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-brand-navy outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 sm:px-3"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      <span className="max-sm:hidden">Back</span>
    </button>
  );
}
