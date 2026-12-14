import { ArrowRight, ClipboardList, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PATHS } from '@/lib/paths';
import type { StudentAssignmentListItem } from '../queries';

function formatDueDate(value: string | null) {
  if (!value) return 'No due date';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function dueCopy(item: StudentAssignmentListItem) {
  if (!item.dueAt) return 'No due date';
  const due = new Date(item.dueAt);
  const now = new Date();
  if (due.getTime() > now.getTime()) {
    const days = Math.max(0, Math.ceil((due.getTime() - now.getTime()) / 86400000));
    return `Due ${formatDueDate(item.dueAt)} · due in ${String(days)} ${days === 1 ? 'day' : 'days'}`;
  }
  return `Due ${formatDueDate(item.dueAt)} · overdue`;
}

function submissionLabel(item: StudentAssignmentListItem) {
  if (item.submissionState === 'GRADED') return 'Graded';
  if (item.submissionState === 'SUBMITTED') return 'Submitted';
  if (
    item.dueAt &&
    new Date(item.dueAt).getTime() < Date.now() &&
    !item.canSubmit
  ) {
    return 'Closed';
  }
  if (item.canSubmit) return 'Not started';
  return 'Not submitted';
}

export function StudentAssignmentList({
  items,
  isPending,
  isError,
  onRetry,
}: {
  items?: StudentAssignmentListItem[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isPending) {
    return (
      <div
        role="status"
        aria-label="Loading assignments"
        aria-busy="true"
        className="grid gap-3"
      >
        {[0, 1, 2].map((item) => (
          <div key={item} aria-hidden="true" className="h-36 animate-pulse rounded-3xl bg-gray-100" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-3">
        <Alert>We couldn&apos;t load your assignments. Please try again.</Alert>
        <Button type="button" variant="secondary" onClick={onRetry}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!items?.length) {
    return (
      <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-teal-100 text-brand-navy">
          <ClipboardList className="size-7" aria-hidden="true" />
        </span>
        <h2 className="text-lg font-semibold">No assignments found</h2>
        <p className="max-w-md text-sm text-gray-600">
          There are no published assignments in this status right now.
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-3" aria-label="Assignments">
      {items.map((item) => {
        const label = submissionLabel(item);
        const overdue = item.isLate;
        const submitted = item.submissionState === 'SUBMITTED';
        const graded = item.submissionState === 'GRADED';
        const answered =
          item.submissionState === 'NOT_SUBMITTED'
            ? null
            : item.submittedAt
              ? 1
              : null;
        return (
          <li
            key={`${item.deliveryId}-${item.id}`}
            className={cn(
              'grid gap-4 rounded-3xl border border-gray-200 bg-white px-5 py-5 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto]',
              item.submissionState === 'NOT_SUBMITTED' &&
                item.submittedAt === null &&
                'border-brand-navy',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-13 place-items-center rounded-2xl bg-coral-500 text-brand-navy',
                overdue && 'bg-magenta-100',
                graded && 'bg-teal-100',
              )}
            >
              <ClipboardList className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-brand-navy">{item.title}</h2>
              <p className="mt-1 text-sm text-gray-600">
                {item.courseTitle} · {item.sectionLabel}
              </p>
              {(item.moduleTitle ?? item.lessonTitle) && (
                <p className="mt-0.5 text-xs text-gray-500">
                  {[item.moduleTitle, item.lessonTitle].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="mt-2 text-sm text-gray-700">
                <span aria-hidden="true">▣ </span>
                {dueCopy(item)}
              </p>
              {item.allowResubmission && item.submissionState === 'NOT_SUBMITTED' && (
                <p className="mt-1 text-xs text-gray-500">Resubmission is allowed</p>
              )}
              {answered === 1 && item.submissionState !== 'NOT_SUBMITTED' && (
                <p className="mt-1 text-xs text-gray-600">Submission received</p>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center">
              <Badge
                variant={
                  overdue
                    ? 'danger'
                    : graded
                      ? 'success'
                      : submitted
                        ? 'neutral'
                        : 'warning'
                }
              >
                {label}
              </Badge>
              <Link
                to={PATHS.student.assignment(item.deliveryId, item.id)}
                aria-label={`View ${item.title}`}
                className="grid size-11 place-items-center rounded-full text-brand-navy outline-none hover:bg-gray-100 focus-visible:ring-4 focus-visible:ring-ring/40"
              >
                <ArrowRight className="size-5" aria-hidden="true" />
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
