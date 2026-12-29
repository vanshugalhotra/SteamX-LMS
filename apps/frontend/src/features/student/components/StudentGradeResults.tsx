/** One course's grades as a table: every assignment, then the total average. */
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getAssignmentStatus } from '../model/assignment-status';
import { getGradeRows, type StudentGradeRow } from '../model/grade-history';
import type { StudentAssignmentGrade, StudentLearningCourse } from '../model/types';
import type { StudentGradeHistory } from '../queries';
import { sectionTitleClass } from './student-styles';

/**
 * Below 1024px a row is a small grid: title, grade and score on one line, the rest below. A grid
 * is no table to a screen reader, so the table roles are written out.
 */
const rowClass =
  'max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] max-lg:gap-x-2 max-lg:gap-y-2 max-lg:px-4 max-lg:py-4';
const cellClass = 'text-left align-top lg:px-4 lg:py-3 lg:first:pl-6 lg:last:pr-6';
const detailCellClass = cn(cellClass, 'max-lg:order-last max-lg:col-span-full');
const numberCellClass = cn(cellClass, 'text-right font-heading font-semibold text-heading');
const linkClass =
  'rounded-sm underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function GradeCells({
  grade,
}: {
  grade: Pick<StudentAssignmentGrade, 'letter' | 'percent'> | null;
}) {
  return (
    <>
      <td role="cell" className={numberCellClass}>
        {grade?.letter ?? <NoValue />}
      </td>
      <td role="cell" className={cn(numberCellClass, 'tabular-nums')}>
        {/* Rounded down, like the letter. */}
        {grade ? `${String(Math.floor(grade.percent))}%` : <NoValue />}
      </td>
    </>
  );
}

function NoValue() {
  return (
    <>
      <span aria-hidden="true" className="font-normal text-neutral-500">
        –
      </span>
      <span className="sr-only">No grade</span>
    </>
  );
}

function GradeRow({ deliveryId, row }: { deliveryId: string; row: StudentGradeRow }) {
  const { assignment, result, moduleTitle } = row;
  const { grade } = assignment;
  const status = getAssignmentStatus(assignment);
  const to = PATHS.student.assignment(deliveryId, assignment.id);
  const canImprove = grade && grade.percent < 100 && assignment.canSubmit;

  return (
    <tr role="row" className={cn(rowClass, 'hover:bg-neutral-50')}>
      <th role="rowheader" scope="row" className={cn(cellClass, 'font-normal')}>
        <Link to={to} className={cn(linkClass, 'wrap-break-word font-semibold text-heading')}>
          {assignment.title}
        </Link>
        {moduleTitle && (
          <span className="mt-0.5 block wrap-break-word text-xs text-neutral-600">
            {moduleTitle}
          </span>
        )}
      </th>
      <td
        role="cell"
        className={cn(
          detailCellClass,
          'max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-2',
        )}
      >
        <Badge variant={status.variant}>{status.label}</Badge>
        <span className="block text-xs text-neutral-600 lg:mt-1">
          {result ? formatDate(result.gradedAt) : !grade && status.line}
        </span>
      </td>
      <td
        role="cell"
        className={cn(detailCellClass, !result?.feedback && !canImprove && 'max-lg:hidden')}
      >
        {result?.feedback && (
          <p className="max-w-[70ch] whitespace-pre-line wrap-break-word text-neutral-800">
            {result.feedback}
          </p>
        )}
        {canImprove && (
          <Link
            to={to}
            aria-label={`Improve and resubmit ${assignment.title}`}
            className={cn(
              linkClass,
              'inline-flex items-center font-medium text-primary pointer-coarse:min-h-11',
              result?.feedback && 'mt-1',
            )}
          >
            Improve and resubmit
          </Link>
        )}
      </td>
      <GradeCells grade={grade} />
    </tr>
  );
}

export function StudentGradeResults({
  course,
  history,
}: {
  course: StudentLearningCourse;
  history: StudentGradeHistory;
}) {
  const rows = getGradeRows(history);
  const gradedCount = rows.filter(({ assignment }) => assignment.grade).length;
  const headClass = 'px-4 py-3 font-medium first:pl-6 last:pr-6';

  return (
    <section aria-labelledby="student-grade-table" className="space-y-3">
      <div>
        <h2 id="student-grade-table" className={sectionTitleClass}>
          {course.course.title}
        </h2>
        <p className="mt-0.5 wrap-break-word text-sm text-neutral-600">
          {course.label} · {course.academicYear}
        </p>
      </div>
      {/* `clip`, not `hidden`: the total row must stick to the window. */}
      <div className="overflow-clip rounded-lg border border-border bg-white">
        <table
          role="table"
          aria-labelledby="student-grade-table"
          className="w-full border-collapse text-sm max-lg:block"
        >
          <thead
            role="rowgroup"
            className="bg-neutral-100 text-left text-neutral-700 max-lg:sr-only"
          >
            <tr role="row">
              <th role="columnheader" scope="col" className={cn(headClass, 'w-[28%]')}>
                Assignment
              </th>
              <th role="columnheader" scope="col" className={cn(headClass, 'w-[20%]')}>
                Status
              </th>
              <th role="columnheader" scope="col" className={headClass}>
                Teacher feedback
              </th>
              <th role="columnheader" scope="col" className={cn(headClass, 'w-20 text-right')}>
                Grade
              </th>
              <th role="columnheader" scope="col" className={cn(headClass, 'w-24 text-right')}>
                Score
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-border max-lg:block">
            {rows.map((row) => (
              <GradeRow key={row.assignment.id} deliveryId={course.deliveryId} row={row} />
            ))}
          </tbody>
          {/* Stays in view while the student scrolls a long table. */}
          <tfoot
            role="rowgroup"
            className="sticky bottom-0 bg-teal-100 text-base text-heading max-lg:block"
          >
            <tr role="row" className={rowClass}>
              <th role="rowheader" scope="row" className={cn(cellClass, 'font-semibold')}>
                Total average
              </th>
              <td role="cell" colSpan={2} className={cn(detailCellClass, 'text-sm')}>
                {gradedCount === 0
                  ? 'No grades yet'
                  : `${String(gradedCount)} of ${String(rows.length)} graded`}
              </td>
              <GradeCells grade={history.grades.average} />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
