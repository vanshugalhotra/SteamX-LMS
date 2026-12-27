import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PATHS, withParams } from '@/lib/paths';
import type {
  AdminDashboardAttention,
  DeliveryCapReachedItem,
  ExpiringSubscriptionItem,
  ProblemAssetItem,
  RecentlyExpiredSubscriptionItem,
  SetupIncompleteItem,
} from '../model/types';
import { formatDateTime, formatDayMonthYear } from '@/lib/date-helper';

interface AttentionItem {
  /** Only needed where label, description and link can be the same for two rows. */
  id?: string;
  label: string;
  description: string;
  to: string;
}

interface CategoryProps {
  title: string;
  total: number;
  items: AttentionItem[];
  listPath?: string;
  listLabel?: string;
  icon: IconName;
  tone: 'coral' | 'sun' | 'teal' | 'pink';
  summary?: string;
  showReturnedCount?: boolean;
}

interface AttentionLane {
  title: string;
  tone: 'coral' | 'sun' | 'teal';
  categories: CategoryProps[];
}

const laneStyles = {
  coral: {
    header: 'bg-coral-100',
    dot: 'bg-brand-coral',
  },
  sun: {
    header: 'bg-yellow-100',
    dot: 'bg-brand-accent',
  },
  teal: {
    header: 'bg-teal-100',
    dot: 'bg-brand-secondary',
  },
} as const;

const categoryStyles = {
  coral: { iconBackground: 'bg-coral-200', countBackground: 'bg-brand-coral' },
  sun: { iconBackground: 'bg-yellow-200', countBackground: 'bg-brand-accent' },
  teal: { iconBackground: 'bg-teal-200', countBackground: 'bg-brand-secondary' },
  pink: { iconBackground: 'bg-magenta-200', countBackground: 'bg-brand-tertiary' },
} as const;

function categoryItems(data: AdminDashboardAttention): {
  recentlyExpired: AttentionItem[];
  deliveryCapReached: AttentionItem[];
  expiringSubscriptions: AttentionItem[];
  setupIncomplete: AttentionItem[];
  problemAssets: AttentionItem[];
} {
  return {
    recentlyExpired: data.recentlyExpired.items.map((item: RecentlyExpiredSubscriptionItem) => ({
      label: item.schoolName,
      description: `${item.courseTitle} · Ended ${formatDayMonthYear(item.endDate)} · ${String(item.daysSinceExpiry)} ${item.daysSinceExpiry === 1 ? 'day' : 'days'} ago`,
      to: PATHS.admin.subscriptionEdit(item.subscriptionId),
    })),
    deliveryCapReached: data.deliveryCapReached.items.map((item: DeliveryCapReachedItem) => ({
      label: item.schoolName,
      description: `${item.courseTitle} · ${String(item.activeDeliveries)} of ${String(item.maxDeliveries)} active deliveries`,
      to: PATHS.admin.subscriptionEdit(item.subscriptionId),
    })),
    expiringSubscriptions: data.expiringSubscriptions.items.map(
      (item: ExpiringSubscriptionItem) => ({
        label: item.schoolName,
        description: `${item.courseTitle} · Ends ${formatDayMonthYear(item.endDate)} · ${
          item.daysLeft === 0
            ? 'Ends today'
            : `in ${String(item.daysLeft)} ${item.daysLeft === 1 ? 'day' : 'days'}`
        }`,
        to: PATHS.admin.subscriptionEdit(item.subscriptionId),
      }),
    ),
    setupIncomplete: data.setupIncomplete.items.map((item: SetupIncompleteItem) => ({
      id: `${item.subscriptionId}:${item.deliveryId ?? ''}`,
      label: item.schoolName,
      description: `${item.courseTitle} · ${setupReason(item.reason)}`,
      to: setupPath(item),
    })),
    problemAssets: data.problemAssets.items.map((item: ProblemAssetItem) => ({
      label: item.title,
      description:
        item.reason === 'FAILED'
          ? 'Latest file processing failed'
          : `File processing is taking too long · Since ${formatDateTime(item.since)}`,
      to: PATHS.admin.assetView(item.assetId),
    })),
  };
}

/** Where the missing piece is added. */
function setupPath({ reason, deliveryId, schoolId, courseId }: SetupIncompleteItem) {
  if (reason === 'NO_DELIVERY' || deliveryId === null) {
    return withParams(PATHS.admin.deliveryNew, { schoolId, courseId });
  }
  return reason === 'NO_TEACHER'
    ? PATHS.admin.deliveryTeachers(deliveryId)
    : PATHS.admin.deliveryStudents(deliveryId);
}

function setupReason(reason: SetupIncompleteItem['reason']) {
  switch (reason) {
    case 'NO_DELIVERY':
      return 'No active delivery';
    case 'NO_TEACHER':
      return 'No active teacher';
    case 'NO_STUDENTS':
      return 'No active students';
  }
}

function AttentionCategory({
  title,
  total,
  items,
  listPath,
  listLabel = `Open ${title.toLowerCase()}`,
  icon,
  tone,
  summary,
  showReturnedCount = true,
}: CategoryProps) {
  const styles = categoryStyles[tone];
  return (
    <section className="min-w-0 border-t border-gray-200 px-4 pb-4 sm:px-5">
      <div className="mb-1 flex items-center gap-2.5 py-3">
        <PortalIcon name={icon} className={`size-8 rounded-xl ${styles.iconBackground}`} />
        <h3 className="min-w-0 text-sm font-semibold text-brand-navy">{title}</h3>
        <span
          aria-label={`${String(total)} total`}
          className={`ml-auto min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${
            total === 0 ? 'bg-gray-100 text-gray-600' : `${styles.countBackground} text-brand-navy`
          }`}
        >
          {total.toLocaleString()}
        </span>
      </div>

      {total === 0 && items.length === 0 ? (
        <p className="px-1 py-3 text-[13px] text-gray-600">All clear</p>
      ) : (
        <>
          {items.length > 0 ? (
            <ul className="divide-y divide-gray-200">
              {items.map((item) => (
                <li key={item.id ?? `${item.to}:${item.label}:${item.description}`}>
                  <Link
                    to={item.to}
                    className="group flex min-w-0 items-center gap-3 rounded-lg px-2 py-3 text-left outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-break-word text-[13px] font-semibold text-brand-navy">
                        {item.label}
                      </span>
                      <span className="mt-0.5 block wrap-break-word text-xs text-gray-600">
                        {item.description}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-lg leading-none text-gray-600 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    >
                      ›
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : summary ? (
            <p className="px-1 py-3 text-[13px] text-gray-600">{summary}</p>
          ) : (
            <p className="px-1 py-3 text-[13px] text-gray-600">
              No detail rows were returned for the {total.toLocaleString()} reported items.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-2 text-xs">
            {showReturnedCount && items.length !== total && (
              <span className="text-gray-600">
                Showing {items.length.toLocaleString()} of {total.toLocaleString()} reported
              </span>
            )}
            {listPath && (
              <Link
                to={listPath}
                className="rounded-md font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
              >
                {listLabel}
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function DashboardAttentionPanel({ data }: { data: AdminDashboardAttention }) {
  const details = categoryItems(data);
  // The asset list can filter failed files only, not stuck ones. Rows beyond the returned ones may
  // have failed, so the link also stays when the list is cut short.
  const { items: problemItems, total: problemTotal } = data.problemAssets;
  const mayHaveFailedAssets =
    problemItems.some((item) => item.reason === 'FAILED') || problemTotal > problemItems.length;
  const storageSummary = data.storageCleanup.oldestQueuedAt
    ? `Oldest queued ${formatDateTime(data.storageCleanup.oldestQueuedAt)}`
    : 'Oldest queued timestamp unavailable';
  const lanes: AttentionLane[] = [
    {
      title: 'Act now',
      tone: 'coral',
      categories: [
        {
          title: 'Recently expired',
          ...data.recentlyExpired,
          items: details.recentlyExpired,
          listPath: `${PATHS.admin.subscriptions}?status=EXPIRED&sort=start`,
          icon: 'subscriptions',
          tone: 'coral',
        },
        {
          title: 'Delivery cap reached',
          ...data.deliveryCapReached,
          items: details.deliveryCapReached,
          listPath: PATHS.admin.subscriptions,
          icon: 'deliveries',
          tone: 'coral',
        },
      ],
    },
    {
      title: 'Plan this week',
      tone: 'sun',
      categories: [
        {
          title: 'Expiring subscriptions',
          ...data.expiringSubscriptions,
          items: details.expiringSubscriptions,
          listPath: PATHS.admin.subscriptions,
          icon: 'subscriptions',
          tone: 'sun',
        },
        {
          title: 'Incomplete setup',
          ...data.setupIncomplete,
          items: details.setupIncomplete,
          listPath: PATHS.admin.schools,
          icon: 'schools',
          tone: 'pink',
        },
      ],
    },
    {
      title: 'Tidy up',
      tone: 'teal',
      categories: [
        {
          title: 'Problem assets',
          ...data.problemAssets,
          items: details.problemAssets,
          listPath: mayHaveFailedAssets ? `${PATHS.admin.assets}?fileStatus=FAILED` : undefined,
          listLabel: 'Open failed assets',
          icon: 'assets',
          tone: 'sun',
        },
        {
          title: 'Storage cleanup',
          total: data.storageCleanup.pending,
          items: [],
          listPath: PATHS.admin.assets,
          icon: 'assets',
          tone: 'teal',
          summary: data.storageCleanup.pending > 0 ? storageSummary : undefined,
          showReturnedCount: false,
        },
      ],
    },
  ];
  const total = lanes.flatMap((lane) => lane.categories).reduce((sum, item) => sum + item.total, 0);

  return (
    <section
      aria-labelledby="admin-dashboard-attention-title"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-gray-200 px-5 py-4 sm:px-6">
        <h2
          id="admin-dashboard-attention-title"
          className="text-[17px] font-semibold text-brand-navy"
        >
          Needs attention
        </h2>
        <p className="text-[13px] text-gray-600">
          {total === 0 ? 'Nothing waiting on you' : `${total.toLocaleString()} reported items`}
        </p>
      </header>
      {total === 0 && (
        <div
          role="status"
          className="flex items-center gap-3 border-b border-gray-200 px-5 py-4 sm:px-6"
        >
          <CheckCircle2 className="size-5 shrink-0 text-teal-600" aria-hidden="true" />
          <p className="text-sm text-gray-600">
            All clear across subscriptions, setup, and assets.
          </p>
        </div>
      )}
      <div className="grid md:grid-cols-2 xl:grid-cols-3">
        {lanes.map((lane) => (
          <section
            key={lane.title}
            aria-label={lane.title}
            className={`min-w-0 ${lane.title !== 'Act now' ? 'border-t border-gray-200 md:border-l xl:border-t-0' : ''}`}
          >
            <header
              className={`flex items-center gap-2.5 px-4 py-3 sm:px-5 ${laneStyles[lane.tone].header}`}
            >
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full ${laneStyles[lane.tone].dot}`}
              />
              <h3 className="text-xs font-bold uppercase tracking-wider text-brand-navy">
                {lane.title}
              </h3>
              <span
                className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold text-brand-navy ${laneStyles[lane.tone].header}`}
              >
                {lane.categories.reduce((sum, item) => sum + item.total, 0).toLocaleString()}
              </span>
            </header>
            <div>
              {lane.categories.map((category) => (
                <AttentionCategory key={category.title} {...category} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
