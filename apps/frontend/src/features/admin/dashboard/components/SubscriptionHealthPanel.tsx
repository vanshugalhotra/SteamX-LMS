import { Link } from 'react-router';
import { PATHS } from '@/lib/paths';
import type {
  AdminDashboardAttention,
  AdminDashboardSummary,
  ExpiringSubscriptionItem,
  RecentlyExpiredSubscriptionItem,
} from '../model/types';

interface TimelineEntry {
  schoolName: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
  offsetDays: number;
  kind: 'expired' | 'expiring';
}

interface SubscriptionHealthPanelProps {
  summary: AdminDashboardSummary;
  attention: AdminDashboardAttention;
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date);
}

function timelineEntries(data: AdminDashboardAttention): TimelineEntry[] {
  const expired = data.recentlyExpired.items.map((item: RecentlyExpiredSubscriptionItem) => ({
    schoolName: item.schoolName,
    courseTitle: item.courseTitle,
    subscriptionId: item.subscriptionId,
    endDate: item.endDate,
    offsetDays: -item.daysSinceExpiry,
    kind: 'expired' as const,
  }));
  const expiring = data.expiringSubscriptions.items.map((item: ExpiringSubscriptionItem) => ({
    schoolName: item.schoolName,
    courseTitle: item.courseTitle,
    subscriptionId: item.subscriptionId,
    endDate: item.endDate,
    offsetDays: item.daysLeft,
    kind: 'expiring' as const,
  }));
  return [...expired, ...expiring].sort((a, b) => a.offsetDays - b.offsetDays);
}

export function SubscriptionHealthPanel({ summary, attention }: SubscriptionHealthPanelProps) {
  const expiring = attention.expiringSubscriptions.total;
  const recent = attention.recentlyExpired.total;
  const notExpiringSoon =
    expiring <= summary.validSubscriptions ? summary.validSubscriptions - expiring : null;
  const segments = [
    { label: 'Valid, not expiring soon', count: notExpiringSoon, color: 'bg-brand-secondary' },
    { label: 'Valid, expiring soon', count: expiring, color: 'bg-brand-accent' },
    { label: 'Recently expired', count: recent, color: 'bg-brand-coral' },
  ];
  const tracked = notExpiringSoon === null ? null : notExpiringSoon + expiring + recent;
  const returnedCount =
    attention.expiringSubscriptions.items.length + attention.recentlyExpired.items.length;
  const totalCount = attention.expiringSubscriptions.total + attention.recentlyExpired.total;
  const rows = timelineEntries(attention);
  const maxOffset = Math.max(1, ...rows.map((entry) => Math.abs(entry.offsetDays)));

  return (
    <section
      aria-labelledby="admin-dashboard-health-title"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-gray-200 px-5 py-4 sm:px-6">
        <h2 id="admin-dashboard-health-title" className="text-[17px] font-semibold text-brand-navy">
          Subscription health
        </h2>
        <p className="text-[13px] text-gray-600">
          {tracked === null ? 'Partial data' : `${tracked.toLocaleString()} tracked`}
        </p>
      </header>

      <div className="px-5 py-5 sm:px-6">
        <div
          role="img"
          aria-label={`Subscription breakdown: ${segments
            .map(({ label, count }) => `${label} ${count?.toLocaleString() ?? 'not available'}`)
            .join(', ')}`}
          className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-gray-100"
        >
          {tracked !== null &&
            tracked > 0 &&
            segments.map(
              ({ label, count, color }) =>
                count !== null &&
                count > 0 && (
                  <span
                    key={label}
                    aria-hidden="true"
                    className={color}
                    style={{ flex: `${String(count)} 1 0%` }}
                  />
                ),
            )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {segments.map(({ label, count, color }) => (
            <div key={label} className="min-w-0">
              <p className="flex items-center gap-2 text-[13px] text-gray-600">
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
                {label}
              </p>
              <p className="mt-0.5 text-2xl font-bold leading-tight text-brand-navy">
                {count === null ? 'Not available' : count.toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-gray-200 px-5 py-5 sm:px-6">
        <h3 className="text-sm font-semibold text-brand-navy">Subscription end dates</h3>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full bg-brand-coral" />
              Expired
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full bg-brand-accent" />
              Expiring
            </span>
            <span>The vertical line is today</span>
          </div>
          {returnedCount < totalCount && (
            <span>
              Showing {returnedCount.toLocaleString()} of {totalCount.toLocaleString()} reported
            </span>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-gray-300 px-4 py-6 text-center text-[13px] text-gray-600">
            {totalCount === 0
              ? 'No recent or upcoming subscription end dates.'
              : `No end-date details were returned for ${totalCount.toLocaleString()} reported subscriptions.`}
          </p>
        ) : (
          <ul className="mt-3">
            {rows.map((entry) => {
              const isPast = entry.offsetDays < 0;
              const width = `${String(Math.max(3, (Math.abs(entry.offsetDays) / maxOffset) * 50))}%`;
              const offsetLabel =
                entry.offsetDays === 0
                  ? 'Today'
                  : isPast
                    ? `${String(Math.abs(entry.offsetDays))} ${Math.abs(entry.offsetDays) === 1 ? 'day' : 'days'} ago`
                    : `in ${String(entry.offsetDays)} ${entry.offsetDays === 1 ? 'day' : 'days'}`;
              return (
                <li key={entry.subscriptionId}>
                  <Link
                    to={PATHS.admin.subscriptionEdit(entry.subscriptionId)}
                    title={`${entry.schoolName} · ${entry.courseTitle}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-[13px] font-medium text-brand-navy outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 sm:grid-cols-[minmax(0,30%)_minmax(0,1fr)_110px] sm:gap-3"
                  >
                    <span className="min-w-0 truncate">{entry.schoolName}</span>
                    <span aria-hidden="true" className="relative col-span-2 h-4 sm:col-span-1">
                      <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-100" />
                      <span className="absolute bottom-0 top-0 left-1/2 z-10 w-0.5 bg-brand-navy/20" />
                      <span
                        className={`absolute top-0.75 z-20 h-2.5 rounded-full ${
                          entry.kind === 'expired' ? 'bg-brand-coral' : 'bg-brand-accent'
                        }`}
                        style={{
                          width,
                          ...(isPast ? { right: '50%' } : { left: '50%' }),
                        }}
                      />
                    </span>
                    <span className="text-right text-xs">
                      <span className="block">{offsetLabel}</span>
                      <span className="block font-normal text-gray-600">
                        {formatDate(entry.endDate)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
