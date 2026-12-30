import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router';

/**
 * React Router numbers this tab's in-app history entries from 0. `history.length` would also count
 * other sites, so Back could leave the app.
 */
function hasPreviousPage() {
  const state = window.history.state as { idx?: number } | null;
  return (state?.idx ?? 0) > 0;
}

/** Back to the last page with its filters, or to `fallbackPath` after a direct link. */
export function BackButton({ fallbackPath }: { fallbackPath: string }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => {
        if (hasPreviousPage()) void navigate(-1);
        else void navigate(fallbackPath, { replace: true });
      }}
      className="inline-flex size-9 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
