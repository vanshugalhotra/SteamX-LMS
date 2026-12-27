/**
 * What an admin has to fix now. Every row opens the page that fixes it; boxes and groups without
 * anything to do are hidden.
 */
import { useId, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { formatDate, formatDateTime, formatDayMonthYear } from '@/lib/date-helper';
import { PATHS, withParams } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';
import type {
  AdminDashboardAttention,
  ProblemAssetItem,
  SetupIncompleteItem,
  StorageCleanup,
} from '../model/types';

const COLLAPSED_ROWS = 5;
/** Deleted files normally wait a little over an hour, so newer items are not a problem yet. */
const STORAGE_CLEANUP_STUCK_MS = 24 * 60 * 60 * 1000;

interface AttentionRow {
  id: string;
  label: string;
  description: string;
  to: string;
  action?: string;
}

interface AttentionBox {
  title: string;
  hint?: string;
  /** All items, also those beyond the returned rows. */
  total: number;
  rows: AttentionRow[];
  listLink?: { to: string; label: string };
  icon: IconName;
  tone: keyof typeof boxStyles;
}

interface AttentionGroup {
  title: string;
  tone: keyof typeof groupStyles;
  boxes: AttentionBox[];
}

const groupStyles = {
  coral: { header: 'bg-coral-100', dot: 'bg-brand-coral' },
  sun: { header: 'bg-yellow-100', dot: 'bg-brand-accent' },
  teal: { header: 'bg-teal-100', dot: 'bg-brand-secondary' },
} as const;

const boxStyles = {
  coral: { icon: 'bg-coral-200', count: 'bg-brand-coral' },
  sun: { icon: 'bg-yellow-200', count: 'bg-brand-accent' },
  teal: { icon: 'bg-teal-200', count: 'bg-brand-secondary' },
  pink: { icon: 'bg-magenta-200', count: 'bg-brand-tertiary' },
} as const;

function attentionGroups(data: AdminDashboardAttention): AttentionGroup[] {
  const { recentlyExpired, expiringSubscriptions, setupIncomplete, problemAssets } = data;
  const groups: AttentionGroup[] = [
    {
      title: 'Act now',
      tone: 'coral',
      boxes: [
        {
          title: 'Recently expired',
          hint: 'Ended in the last 60 days.',
          total: recentlyExpired.total,
          rows: recentlyExpired.items.map((item) => ({
            id: item.subscriptionId,
            label: item.schoolName,
            description: `${item.courseTitle} · Ended ${formatDayMonthYear(item.endDate)} · ${plural(item.daysSinceExpiry, 'day')} ago`,
            to: PATHS.admin.subscriptionRenew(item.subscriptionId),
            action: 'Renew',
          })),
          icon: 'subscriptions',
          tone: 'coral',
        },
      ],
    },
    {
      title: 'Plan this week',
      tone: 'sun',
      boxes: [
        {
          title: 'Expiring subscriptions',
          hint: "Ends within 30 days. After the end date, students lose access and teachers can't grade.",
          total: expiringSubscriptions.total,
          rows: expiringSubscriptions.items.map((item) => ({
            id: item.subscriptionId,
            label: item.schoolName,
            description: `${item.courseTitle} · ${
              item.daysLeft === 0
                ? 'Ends today'
                : `Ends ${formatDayMonthYear(item.endDate)} · in ${plural(item.daysLeft, 'day')}`
            }`,
            to: PATHS.admin.subscriptionRenew(item.subscriptionId),
            action: 'Renew',
          })),
          icon: 'subscriptions',
          tone: 'sun',
        },
        {
          title: 'Incomplete setup',
          hint: 'Subscription started over 7 days ago.',
          total: setupIncomplete.total,
          rows: setupIncomplete.items.map((item) => ({
            id: item.deliveryId ?? item.subscriptionId,
            label: item.schoolName,
            description: [item.courseTitle, item.deliveryLabel, setupProblem(item)]
              .filter(Boolean)
              .join(' · '),
            to: setupPath(item),
          })),
          icon: 'schools',
          tone: 'pink',
        },
      ],
    },
    {
      title: 'Tidy up',
      tone: 'teal',
      boxes: [
        {
          title: 'Problem assets',
          total: problemAssets.total,
          rows: problemAssets.items.map((item) => ({
            id: item.assetId,
            label: item.title,
            description: assetProblem(item),
            to: PATHS.admin.assetView(item.assetId),
          })),
          // The asset list can filter failed files only, not stuck ones. Rows beyond the returned
          // ones may have failed, so the link also stays when the list is cut short.
          listLink:
            problemAssets.items.some((item) => item.reason === 'FAILED') ||
            problemAssets.total > problemAssets.items.length
              ? { to: `${PATHS.admin.assets}?fileStatus=FAILED`, label: 'Open failed assets' }
              : undefined,
          icon: 'assets',
          tone: 'sun',
        },
        storageCleanupBox(data.storageCleanup),
      ],
    },
  ];

  return groups
    .map((group) => ({ ...group, boxes: group.boxes.filter((box) => box.total > 0) }))
    .filter((group) => group.boxes.length > 0);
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

function setupProblem({ reason, hasActiveStudents }: SetupIncompleteItem) {
  switch (reason) {
    case 'NO_DELIVERY':
      return 'No active delivery';
    case 'NO_TEACHER':
      return hasActiveStudents ? 'No active teacher' : 'No active teacher or students';
    case 'NO_STUDENTS':
      return 'No active students';
  }
}

function assetProblem({ reason, hasLiveFile }: ProblemAssetItem) {
  if (reason === 'FAILED') {
    return hasLiveFile
      ? 'Replacement failed. The old file is still live.'
      : 'Upload failed. There is no file to show.';
  }
  return hasLiveFile
    ? 'Replacement is taking too long. The old file is still live.'
    : 'Processing is taking too long.';
}

function isCleanupStuck(oldestQueuedAt: string) {
  return Date.now() - new Date(oldestQueuedAt).getTime() > STORAGE_CLEANUP_STUCK_MS;
}

/** One problem however many files wait: an admin can only report it. */
function storageCleanupBox({ pending, oldestQueuedAt }: StorageCleanup): AttentionBox {
  const isStuck = oldestQueuedAt !== null && isCleanupStuck(oldestQueuedAt);
  return {
    title: 'Storage cleanup',
    hint: isStuck
      ? `${plural(pending, 'deleted file or folder', 'deleted files or folders')} still in storage, the oldest since ${formatDate(oldestQueuedAt, 'en-GB')}. Tell the technical team.`
      : undefined,
    total: isStuck ? 1 : 0,
    rows: [],
    icon: 'assets',
    tone: 'teal',
  };
}

function AttentionBoxSection({ title, hint, total, rows, listLink, icon, tone }: AttentionBox) {
  const [expanded, setExpanded] = useState(false);
  const returnState = useReturnState();
  const listId = useId();
  const styles = boxStyles[tone];
  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_ROWS);
  const isCutShort = rows.length > 0 && total > rows.length;

  return (
    <section className="min-w-0 border-t border-gray-200 px-4 pb-4 sm:px-5">
      <div className="flex items-center gap-2.5 py-3">
        <PortalIcon name={icon} className={cn('size-8 rounded-xl', styles.icon)} />
        <h4 className="min-w-0 text-sm font-semibold text-brand-navy">{title}</h4>
        <span
          aria-label={`${String(total)} total`}
          className={cn(
            'ml-auto min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-semibold text-brand-navy',
            styles.count,
          )}
        >
          {total.toLocaleString()}
        </span>
      </div>
      {hint && <p className="px-2 pb-1 text-xs text-gray-600">{hint}</p>}

      {rows.length > 0 && (
        <ul id={listId} className="divide-y divide-gray-200">
          {visibleRows.map((row) => (
            <li key={row.id}>
              <Link
                to={row.to}
                state={returnState}
                className="group flex min-w-0 items-center gap-3 rounded-lg px-2 py-3 text-left outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40"
              >
                <span className="min-w-0 flex-1">
                  <span className="block wrap-break-word text-[13px] font-semibold text-brand-navy">
                    {row.label}
                  </span>
                  <span className="mt-0.5 block wrap-break-word text-xs text-gray-600">
                    {row.description}
                  </span>
                </span>
                {row.action && (
                  <span className="shrink-0 text-xs font-semibold text-brand-navy group-hover:underline">
                    {row.action}
                  </span>
                )}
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
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-2 text-xs">
        {rows.length > COLLAPSED_ROWS && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => {
              setExpanded(!expanded);
            }}
            className="rounded-md pt-2 font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            {expanded
              ? 'Show fewer'
              : `Show ${isCutShort ? 'first' : 'all'} ${String(rows.length)}`}
          </button>
        )}
        {listLink && (
          <Link
            to={listLink.to}
            className="rounded-md pt-2 font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            {listLink.label}
          </Link>
        )}
        {isCutShort && (
          <p className="pt-2 text-gray-600">
            {rows.length} of {total.toLocaleString()} are listed. The rest appear as you fix these.
          </p>
        )}
      </div>
    </section>
  );
}

/** Always shown, so an admin can see that the cleanup runs. Once it is stuck, its box takes over. */
function StorageCleanupStatus({ pending, oldestQueuedAt }: StorageCleanup) {
  if (oldestQueuedAt !== null && isCleanupStuck(oldestQueuedAt)) return null;
  return (
    <p className="border-t border-gray-200 px-5 py-3 text-xs text-gray-600 sm:px-6">
      <span className="font-semibold text-brand-navy">Storage cleanup:</span>{' '}
      {oldestQueuedAt === null
        ? 'no deleted files waiting.'
        : `${plural(pending, 'deleted file or folder', 'deleted files or folders')} waiting to be removed, the oldest since ${formatDateTime(oldestQueuedAt)}. This is normal.`}
    </p>
  );
}

export function DashboardAttentionPanel({ data }: { data: AdminDashboardAttention }) {
  const groups = attentionGroups(data);
  const total = groups.flatMap((group) => group.boxes).reduce((sum, box) => sum + box.total, 0);

  return (
    <section
      aria-labelledby="admin-dashboard-attention-title"
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-4 sm:px-6">
        <h2
          id="admin-dashboard-attention-title"
          className="text-[17px] font-semibold text-brand-navy"
        >
          Needs attention
        </h2>
        <p className="text-[13px] text-gray-600">
          {total > 0 && `${plural(total, 'thing')} to fix. `}Inactive schools are not included.
        </p>
      </header>
      {groups.length === 0 ? (
        <p
          role="status"
          className="flex items-center gap-3 border-t border-gray-200 px-5 py-4 text-sm text-gray-600 sm:px-6"
        >
          <CheckCircle2 className="size-5 shrink-0 text-teal-600" aria-hidden="true" />
          All clear
        </p>
      ) : (
        // auto-fit: hidden groups leave no gap, the others share the width.
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] border-t border-gray-200">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title} className="min-w-0">
              <h3
                className={cn(
                  'flex items-center gap-2.5 px-4 py-3 text-xs font-bold uppercase tracking-wider text-brand-navy sm:px-5',
                  groupStyles[group.tone].header,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', groupStyles[group.tone].dot)}
                />
                {group.title}
              </h3>
              {group.boxes.map((box) => (
                <AttentionBoxSection key={box.title} {...box} />
              ))}
            </section>
          ))}
        </div>
      )}
      <StorageCleanupStatus {...data.storageCleanup} />
    </section>
  );
}
