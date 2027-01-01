import { PageTips } from '@/components/ui/page-tips';
import { ErrorState } from '@/components/ui/error-state';
import { DashboardAttentionPanel } from '../dashboard/components/DashboardAttentionPanel';
import { DashboardSummaryCards } from '../dashboard/components/DashboardSummaryCards';
import { useAdminDashboardAttention, useAdminDashboardSummary } from '../dashboard/queries';
import { usePageTitle } from '@/lib/use-page-title';

function LoadingPanel({ label }: { label: string }) {
  return (
    <div role="status" aria-label={`Loading ${label}`} className="space-y-3">
      <span className="sr-only">Loading {label}</span>
      <div className="h-28 animate-pulse rounded-2xl bg-gray-100 motion-reduce:animate-none" />
    </div>
  );
}

const TIPS = [
  'Lists show up to 20 items and leave out inactive schools. Check every end date in Subscriptions.',
  'Files waiting in Storage cleanup are normal. Contact the technical team only if the page asks you to.',
];

export function DashboardPage() {
  usePageTitle('Dashboard');
  const summaryQuery = useAdminDashboardSummary();
  const attentionQuery = useAdminDashboardAttention();

  return (
    <section aria-labelledby="admin-dashboard-title" className="mx-auto w-full max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[13px] font-semibold text-gray-600">Overview</p>
          <div className="flex items-center gap-1">
            <h1
              id="admin-dashboard-title"
              tabIndex={-1}
              className="text-[26px] font-bold tracking-tight text-brand-navy sm:text-[30px]"
            >
              Dashboard
            </h1>
            <PageTips tips={TIPS} />
          </div>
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
        <ErrorState
          context="We couldn't load the totals."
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
        <ErrorState
          context="We couldn't load the attention list."
          error={attentionQuery.error}
          onRetry={() => {
            void attentionQuery.refetch();
          }}
        />
      )}
    </section>
  );
}
