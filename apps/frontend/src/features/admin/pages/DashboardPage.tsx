import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { DashboardAttentionPanel } from '../dashboard/components/DashboardAttentionPanel';
import { DashboardSummaryCards } from '../dashboard/components/DashboardSummaryCards';
import { SubscriptionHealthPanel } from '../dashboard/components/SubscriptionHealthPanel';
import { useAdminDashboardAttention, useAdminDashboardSummary } from '../dashboard/queries';

function DashboardQueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof ApiError && error.status === 401) {
    return (
      <div className="space-y-3">
        <Alert>Your session has ended. Sign in again to view the admin dashboard.</Alert>
        <ButtonLink to={PATHS.login}>Sign in</ButtonLink>
      </div>
    );
  }
  if (error instanceof ApiError && error.status === 403) {
    return (
      <Alert>
        Admin dashboard access is unavailable for this account. Contact an administrator if you
        believe this is a mistake.
      </Alert>
    );
  }
  return (
    <div className="space-y-3">
      <Alert>{`We couldn't load this dashboard data. ${getErrorMessage(error)}`}</Alert>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function LoadingPanel({ label }: { label: string }) {
  return (
    <div role="status" aria-label={`Loading ${label}`} className="space-y-3">
      <span className="sr-only">Loading {label}</span>
      <div className="h-28 animate-pulse rounded-2xl bg-gray-100 motion-reduce:animate-none" />
    </div>
  );
}

export function DashboardPage() {
  const summaryQuery = useAdminDashboardSummary();
  const attentionQuery = useAdminDashboardAttention();

  return (
    <section aria-labelledby="admin-dashboard-title" className="mx-auto w-full max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[13px] font-semibold text-gray-600">Overview</p>
          <h1
            id="admin-dashboard-title"
            tabIndex={-1}
            className="text-[26px] font-bold tracking-tight text-brand-navy sm:text-[30px]"
          >
            Dashboard
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">
            Subscriptions, people, and the items that need your attention, all in one place.
          </p>
        </div>
      </header>

      {summaryQuery.data ? (
        <DashboardSummaryCards summary={summaryQuery.data} />
      ) : summaryQuery.isPending ? (
        <LoadingPanel label="dashboard summary" />
      ) : (
        <DashboardQueryError
          error={summaryQuery.error}
          onRetry={() => {
            void summaryQuery.refetch();
          }}
        />
      )}

      {attentionQuery.data ? (
        <DashboardAttentionPanel data={attentionQuery.data} />
      ) : attentionQuery.isPending ? (
        <LoadingPanel label="attention items" />
      ) : (
        <DashboardQueryError
          error={attentionQuery.error}
          onRetry={() => {
            void attentionQuery.refetch();
          }}
        />
      )}

      {summaryQuery.data && attentionQuery.data ? (
        <SubscriptionHealthPanel summary={summaryQuery.data} attention={attentionQuery.data} />
      ) : summaryQuery.isPending || attentionQuery.isPending ? (
        <LoadingPanel label="subscription health" />
      ) : (
        <section
          aria-labelledby="admin-dashboard-health-title"
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
        >
          <header className="border-b border-gray-200 px-5 py-4 sm:px-6">
            <h2
              id="admin-dashboard-health-title"
              className="text-[17px] font-semibold text-brand-navy"
            >
              Subscription health
            </h2>
          </header>
          <div role="status" className="p-5 text-sm text-gray-600 sm:p-6">
            Subscription health is unavailable until both dashboard data sources are available.
          </div>
        </section>
      )}
    </section>
  );
}
