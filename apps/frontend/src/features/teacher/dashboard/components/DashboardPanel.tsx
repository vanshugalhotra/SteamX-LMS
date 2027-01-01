import { Skeleton } from '@/components/ui/skeleton';
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

export function DashboardPanel({
  title,
  titleId,
  note,
  actions,
  children,
}: {
  title: string;
  titleId: string;
  note?: string;
  /** Buttons on the right of the heading. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-white"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        {/* Focusable, so the summary tiles can move to a panel. */}
        <h2 id={titleId} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">
          {title}
        </h2>
        {note && <p className="text-sm text-neutral-600">{note}</p>}
        {actions && <div className="ml-auto">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function DashboardPanelLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={`Loading ${label}`} className="space-y-3 p-4">
      <span className="sr-only">Loading {label}</span>
      <Skeleton className="h-12" />
      <Skeleton className="h-20" />
    </div>
  );
}

export function DashboardPanelError({
  error,
  label,
  onRetry,
}: {
  error: unknown;
  label: string;
  onRetry: () => void;
}) {
  return (
    <div className="p-4">
      <ErrorState error={error} context={`We couldn't load ${label}.`} onRetry={onRetry} />
    </div>
  );
}

export function DashboardEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div role="status">
      <EmptyState
        compact
        icon={Check}
        iconClass="bg-teal-100 text-teal-900"
        title={title}
        description={description}
      />
    </div>
  );
}

export const dashboardRowClass =
  'group flex min-w-0 items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none';

export function DashboardPanelFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-4 py-2 text-sm">
      {children}
    </div>
  );
}

export const dashboardTextLinkClass =
  'inline-flex items-center rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-11';
