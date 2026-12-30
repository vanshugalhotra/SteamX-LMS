import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { SteamxIdCell } from '@/features/admin/users/components/SteamxIdCell';
import type { StudentProgress, StudentProgressSort } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';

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
  deliveryId: string;
  /** Lets the student page go back to this search, filter and page. */
  returnState: { from: string };
  pending: boolean;
  removingId: string | null;
  onRemove: (student: StudentProgress) => void;
  /** Left out when the password can't be reset from this delivery. */
  onResetPassword?: (student: StudentProgress) => void;
}

export function getStudentProgressColumns({
  deliveryId,
  returnState,
  pending,
  removingId,
  onRemove,
  onResetPassword,
}: StudentProgressColumnOptions): DataTableColumn<StudentProgress>[] {
  return [
    {
      key: 'student',
      header: 'Student',
      // Room for the avatar and the "Temporary password" badge.
      width: 'minmax(12.5rem, 2fr)',
      cell: (student) => (
        <NameCell
          id={student.id}
          name={student.name}
          link={{ to: PATHS.teacher.deliveryStudent(deliveryId, student.id), state: returnState }}
          detail={
            <>
              <SteamxIdCell steamxId={student.steamxId} />
              {student.mustChangePassword && <Badge variant="warning">Temporary password</Badge>}
            </>
          }
        />
      ),
    },
    {
      key: 'class',
      header: 'Class',
      width: '1.2fr',
      mobileLabel: true,
      cell: ({ classSection }) => `${classSection.className} - ${classSection.sectionName}`,
    },
    {
      key: 'lessons',
      header: 'Lessons completed',
      width: '1.2fr',
      mobileLabel: true,
      cell: ({ lessonsCompleted, lessonsTotal }) =>
        lessonsTotal === 0
          ? 'None released'
          : `${String(lessonsCompleted)} of ${String(lessonsTotal)} lessons`,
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
          'No grades yet'
        ) : (
          <div>
            <p>{averageGradePercent}%</p>
            <p className="text-xs text-neutral-600">
              {graded} of {notSubmitted + submitted + graded} graded
            </p>
          </div>
        ),
    },
    {
      key: 'actions',
      header: '',
      // A fixed width keeps the header in line with the rows.
      width: '13.5rem',
      className: 'md:justify-self-end',
      cell: (student) => (
        <div className="flex gap-2">
          {onResetPassword && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending}
              aria-label={`Reset password for ${student.name}`}
              onClick={() => {
                onResetPassword(student);
              }}
            >
              Reset password
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="dangerOutline"
            disabled={pending}
            aria-label={`Remove ${student.name}`}
            onClick={() => {
              onRemove(student);
            }}
          >
            {removingId === student.id ? 'Removing…' : 'Remove'}
          </Button>
        </div>
      ),
    },
  ];
}
