import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';

export function DashboardPanel({
  title,
  titleId,
  note,
  children,
}: {
  title: string;
  titleId: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-gray-200 px-5 py-4 sm:px-6">
        <h2 id={titleId} className="text-[17px] font-semibold text-brand-navy">
          {title}
        </h2>
        {note && <p className="text-xs text-gray-600">{note}</p>}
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
  if (error instanceof ApiError && error.status === 401) {
    return (
      <div className="space-y-3 p-5 sm:p-6">
        <Alert>Your session has ended. Sign in again to view this dashboard data.</Alert>
        <ButtonLink to={PATHS.login}>Sign in</ButtonLink>
      </div>
    );
  }
  if (error instanceof ApiError && error.status === 403) {
    return (
      <div className="p-5 sm:p-6">
        <Alert>You don&apos;t have access to this dashboard data.</Alert>
      </div>
    );
  }
  return (
    <div className="space-y-3 p-5 sm:p-6">
      <Alert>{`We couldn't load ${label}. ${getErrorMessage(error)}`}</Alert>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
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
