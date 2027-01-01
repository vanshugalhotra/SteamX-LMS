/** One student's assignments, grouped by what the teacher can do next. */
import { CalendarOff, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import { DateTile } from '@/components/DateTile';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import type { StudentAssignmentProgress } from '@/features/deliveries/model/types';
import { LevelChip } from '@/features/teacher/assignments/components/LevelChip';
import { formatPercent } from '@/features/teacher/assignments/model/roster';
import { sortByDueDate } from '@/features/teacher/reports/model/report-text';
import { formatDate } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';

/** Every assignment fits exactly one group. Work that needs someone to act comes first. */
const GROUPS: { title: string; includes: (assignment: StudentAssignmentProgress) => boolean }[] = [
  { title: 'To grade', includes: ({ status }) => status === 'SUBMITTED' },
  { title: 'Overdue', includes: ({ isOverdue }) => isOverdue },
  {
    title: 'Not submitted yet',
    includes: ({ status, isOverdue }) => status === 'NOT_SUBMITTED' && !isOverdue,
  },
  { title: 'Graded', includes: ({ status }) => status === 'GRADED' },
];

function AssignmentItem({
  deliveryId,
  assignment,
}: {
  deliveryId: string;
  assignment: StudentAssignmentProgress;
}) {
  const returnState = useReturnState();
  const { id, title, dueAt, submittedAt, submissionId, gradePercent, level, letter } = assignment;
  const toGrade = assignment.status === 'SUBMITTED';

  return (
    <li className="flex items-start gap-4 px-4 py-4 sm:px-6">
      {dueAt ? (
        <DateTile date={new Date(dueAt)} overdue={assignment.isOverdue} />
      ) : (
        <span className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-dashed border-neutral-300 text-neutral-500">
          <CalendarOff className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-56 text-sm">
          <Link
            to={PATHS.teacher.deliveryAssignment(deliveryId, id)}
            className="rounded-sm text-base font-semibold wrap-anywhere text-neutral-900 underline-offset-4 hover:underline"
          >
            {title}
          </Link>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-neutral-600">
            {submittedAt ? `Submitted ${formatDate(submittedAt)}` : describeDueDate(dueAt)}
            {/* The API also marks overdue work as late, so check for a submission first. */}
            {submittedAt && assignment.isLate && <Badge variant="warning">Late</Badge>}
          </p>
          {assignment.feedback && (
            <p className="mt-2 line-clamp-2 max-w-[70ch] wrap-anywhere text-neutral-800">
              <span className="font-medium">Your feedback:</span> {assignment.feedback}
            </p>
          )}
          {gradePercent !== null && !assignment.gradeOpenToStudent && (
            <p className="mt-1 text-neutral-600">The student sees this score after the due date.</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {gradePercent !== null && level !== null && (
            <p className="flex items-center gap-2 text-sm font-semibold text-neutral-900 tabular-nums">
              <LevelChip level={level} />
              {letter} · {formatPercent(gradePercent)}
            </p>
          )}
          {submissionId && (
            <ButtonLink
              to={PATHS.teacher.teacherSubmissionDetail(deliveryId, id, submissionId)}
              state={returnState}
              variant={toGrade ? 'default' : 'secondary'}
              size="sm"
              aria-label={`${toGrade ? 'Grade' : 'View answers for'} ${title}`}
            >
              {toGrade ? 'Grade' : 'View answers'}
            </ButtonLink>
          )}
        </div>
      </div>
    </li>
  );
}

export function StudentAssignments({
  deliveryId,
  assignments,
}: {
  deliveryId: string;
  assignments: StudentAssignmentProgress[];
}) {
  const sorted = sortByDueDate(assignments);

  return (
    <section aria-labelledby="student-assignments-title" className="min-w-0 space-y-3">
      <h2 id="student-assignments-title" className="text-lg font-semibold">
        Assignments
      </h2>
      {assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No assignments yet"
          description="Published assignments show here with the student's work and grade."
        />
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-white">
          {GROUPS.map(({ title, includes }) => {
            const items = sorted.filter(includes);
            if (items.length === 0) return null;
            return (
              <div key={title}>
                <h3 className="border-b border-border bg-neutral-50 px-4 py-2.5 font-sans text-sm font-semibold sm:px-6">
                  {title} <span className="font-normal text-neutral-600">({items.length})</span>
                </h3>
                <ul className="divide-y divide-border">
                  {items.map((assignment) => (
                    <AssignmentItem
                      key={assignment.id}
                      deliveryId={deliveryId}
                      assignment={assignment}
                    />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
