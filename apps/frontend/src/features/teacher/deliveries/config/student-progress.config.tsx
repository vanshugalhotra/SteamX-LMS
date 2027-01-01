import { classSectionLabel } from '@/features/class-sections/types';
import { KeyRound, UserMinus } from 'lucide-react';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { SteamxIdCell } from '@/components/ui/steamx-id-cell';
import type { StudentProgress, StudentProgressSort } from '@/features/deliveries/model/types';
import { cn } from '@/lib/utils';

export const STUDENT_PROGRESS_SORT_OPTIONS: { value: StudentProgressSort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'completion', label: 'Least progress first' },
];

/** Not "missing" or "late": the count includes work that is not due yet. */
function describeAssignments({ notSubmitted, submitted, graded }: StudentProgress['assignments']) {
  if (notSubmitted > 0) return `${String(notSubmitted)} not submitted`;
  return submitted + graded > 0 ? 'All submitted' : 'No assignments';
}

interface StudentProgressColumnOptions {
  /** Colour of the progress bar, as a background class. */
  barClass: string;
  pending: boolean;
  onRemove: (student: StudentProgress) => void;
  /** Left out when the password can't be reset from this delivery. */
  onResetPassword?: (student: StudentProgress) => void;
}

export function getStudentProgressColumns({
  barClass,
  pending,
  onRemove,
  onResetPassword,
}: StudentProgressColumnOptions): DataTableColumn<StudentProgress>[] {
  return [
    {
      key: 'student',
      header: 'Student',
      // Room for the avatar and the "Temporary password" badge.
      width: 'minmax(13rem, 2fr)',
      // The row is a link, so nothing in this cell can be clicked by itself.
      cell: ({ id, name, classSection, mustChangePassword }) => (
        <NameCell
          id={id}
          name={name}
          className="@max-3xl:pr-10"
          detail={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {classSectionLabel(classSection)}
              {mustChangePassword && <Badge variant="warning">Temporary password</Badge>}
            </span>
          }
        />
      ),
    },
    {
      key: 'steamxId',
      header: 'STEAMX ID',
      width: '1.3fr',
      mobileLabel: true,
      interactive: true,
      cell: ({ steamxId }) => <SteamxIdCell steamxId={steamxId} />,
    },
    {
      key: 'lessons',
      header: 'Lessons completed',
      width: '1.3fr',
      mobileLabel: true,
      cell: ({ lessonsCompleted, lessonsTotal }) =>
        lessonsTotal === 0 ? (
          <span className="text-neutral-600">None released</span>
        ) : (
          <>
            {lessonsCompleted} of {lessonsTotal}
            <span
              aria-hidden="true"
              className="mt-1.5 block h-1.5 max-w-32 overflow-hidden rounded-full bg-neutral-200"
            >
              <span
                className={cn('block h-full rounded-full', barClass)}
                style={{ width: `${String((lessonsCompleted / lessonsTotal) * 100)}%` }}
              />
            </span>
          </>
        ),
    },
    {
      key: 'assignments',
      header: 'Assignments',
      width: '1.2fr',
      mobileLabel: true,
      cell: (student) => describeAssignments(student.assignments),
    },
    {
      key: 'average',
      header: 'Average grade',
      width: '1fr',
      mobileLabel: true,
      // The average leaves out ungraded work, so show how much of the work it covers.
      cell: ({ averageGradePercent, assignments: { notSubmitted, submitted, graded } }) =>
        averageGradePercent === null ? (
          <span className="text-neutral-600">No grades yet</span>
        ) : (
          <>
            <span className="font-semibold text-neutral-900">{averageGradePercent}%</span>
            <span className="block text-xs text-neutral-600">
              {graded} of {notSubmitted + submitted + graded} graded
            </span>
          </>
        ),
    },
    {
      key: 'actions',
      header: '',
      width: 'auto',
      interactive: true,
      // On a phone it sits beside the name.
      className: '@max-3xl:absolute @max-3xl:top-3.5 @max-3xl:right-3 @3xl:justify-self-end',
      cell: (student) => (
        <ActionMenu
          label={`Actions for ${student.name}`}
          actions={[
            ...(onResetPassword
              ? [
                  {
                    label: 'Reset password',
                    icon: KeyRound,
                    disabled: pending,
                    onSelect: () => {
                      onResetPassword(student);
                    },
                  },
                ]
              : []),
            {
              label: 'Remove from delivery',
              icon: UserMinus,
              danger: true,
              disabled: pending,
              onSelect: () => {
                onRemove(student);
              },
            },
          ]}
        />
      ),
    },
  ];
}
