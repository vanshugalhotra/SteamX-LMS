import type { ReactNode } from 'react';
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
      className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 px-5 py-4 sm:px-6">
        <h2 id={titleId} className="text-[17px] font-semibold text-brand-navy">
          {title}
        </h2>
        {note && <p className="text-xs text-gray-600">{note}</p>}
        {actions && <div className="ml-auto">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function DashboardPanelLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={`Loading ${label}`} className="space-y-3 p-5 sm:p-6">
      <span className="sr-only">Loading {label}</span>
      <div className="h-9 animate-pulse rounded-xl bg-gray-100 motion-reduce:animate-none" />
      <div className="h-20 animate-pulse rounded-xl bg-gray-100 motion-reduce:animate-none" />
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
    <div className="p-5 sm:p-6">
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
    <div role="status" className="flex flex-col items-center gap-2 px-5 py-10 text-center">
      <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-teal-100">
        <span className="text-lg font-semibold text-brand-navy">✓</span>
      </span>
      <p className="text-sm font-semibold text-brand-navy">{title}</p>
      <p className="max-w-lg text-xs leading-relaxed text-gray-600">{description}</p>
    </div>
  );
}

export const dashboardRowClass =
  'flex min-w-0 items-center gap-3 px-5 py-3 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-6';

export function DashboardRowText({ title, detail }: { title: string; detail: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block wrap-break-word text-sm font-semibold text-brand-navy">{title}</span>
      <span className="block wrap-break-word text-xs text-gray-600">{detail}</span>
    </span>
  );
}

export function DashboardPanelFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-gray-200 px-5 py-3 text-sm sm:px-6">
      {children}
    </div>
  );
}

export const dashboardTextLinkClass =
  'rounded-md font-semibold text-brand-navy underline-offset-4 outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40';
