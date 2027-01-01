/** The students of a class with their submission status. Rows with work open it. */
import type { SubmissionState } from '@/features/assignments/model/types';
import { formatPercent } from '@/lib/format-percent';
import { CircleCheck, SearchX } from 'lucide-react';
import { Link, type To } from 'react-router';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { describeDaysAgo } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import type { TeacherSubmissionListItem } from '../model/types';
import { LevelChip } from './LevelChip';

const STATE_LABELS: Record<SubmissionState, string> = {
  NOT_SUBMITTED: 'Not submitted',
  SUBMITTED: 'To grade',
  GRADED: 'Graded',
};

const rowClass = 'relative flex items-center gap-3 border-l-3 px-3 py-2.5';

function StudentStatus({ row }: { row: TeacherSubmissionListItem }) {
  if (row.state === 'NOT_SUBMITTED') {
    // The API marks missing work as late once the due date has passed.
    return row.isLate ? (
      <Badge variant="danger">Missing</Badge>
    ) : (
      <Badge variant="neutral">Not submitted</Badge>
    );
  }
  return row.grade ? (
    <LevelChip level={row.grade.level} />
  ) : (
    <Badge variant="warning">To grade</Badge>
  );
}

function StudentRow({ row, compact }: { row: TeacherSubmissionListItem; compact: boolean }) {
  return (
    <>
      <span className="relative">
        <AvatarInitial name={row.name} colorId={row.studentId} size="sm" />
        {compact && row.state === 'SUBMITTED' && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-warning max-lg:hidden"
          />
        )}
      </span>
      <span className={cn('min-w-0 flex-1', compact && 'lg:sr-only')}>
        <span className="block text-sm font-medium wrap-anywhere text-neutral-900">{row.name}</span>{' '}
        <span className="block text-xs wrap-anywhere text-neutral-600">
          {row.steamxId}
          {row.submittedAt && row.isLate && (
            <span className="font-medium text-danger-ink"> · Late</span>
          )}
        </span>
      </span>{' '}
      <span className={cn('shrink-0 text-right', compact && 'lg:sr-only')}>
        <StudentStatus row={row} />{' '}
        {row.submittedAt && (
          <span className="mt-0.5 block text-xs text-neutral-600">
            {row.grade
              ? `${row.grade.letter} · ${formatPercent(row.grade.percent)}`
              : describeDaysAgo(row.submittedAt)}
          </span>
        )}
      </span>
    </>
  );
}

export function SubmissionRoster({
  rows,
  openId,
  pathOf,
  linkState,
  nothingToGrade,
  compact,
  onOpen,
}: {
  rows: TeacherSubmissionListItem[];
  openId: string;
  pathOf: (submissionId: string) => To;
  linkState: unknown;
  /** The list is empty because all work is graded, not because of a search. */
  nothingToGrade: boolean;
  /** Only the avatars on wide screens, to leave more room for the answers. */
  compact: boolean;
  onOpen: () => void;
}) {
  if (rows.length === 0) {
    // No room for a message beside the avatars; the filter tabs show the count.
    if (compact) return null;
    return nothingToGrade ? (
      <EmptyState
        compact
        icon={CircleCheck}
        iconClass="bg-teal-100 text-teal-900"
        title="Nothing left to grade"
      />
    ) : (
      <EmptyState
        compact
        icon={SearchX}
        iconClass="bg-neutral-100 text-neutral-700"
        title="No students match"
      />
    );
  }

  return (
    <ul className="scrollbar-subtle min-h-0 flex-1 divide-y divide-border overflow-y-auto max-lg:max-h-96">
      {rows.map((row) => {
        const selected = row.submissionId === openId;
        return (
          <li
            key={row.studentId}
            title={compact ? `${row.name} · ${STATE_LABELS[row.state]}` : undefined}
          >
            {row.submissionId ? (
              <Link
                to={pathOf(row.submissionId)}
                state={linkState}
                // Back leaves grading, instead of going through every student opened before.
                replace
                aria-current={selected ? 'page' : undefined}
                onClick={onOpen}
                className={cn(
                  rowClass,
                  compact && 'lg:justify-center lg:px-2',
                  'transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
                  selected
                    ? 'border-l-primary bg-primary-tint'
                    : 'border-l-transparent hover:bg-neutral-100',
                )}
              >
                <StudentRow row={row} compact={compact} />
              </Link>
            ) : (
              <div
                className={cn(
                  rowClass,
                  'border-l-transparent',
                  compact && 'lg:justify-center lg:px-2',
                )}
              >
                <StudentRow row={row} compact={compact} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
