/** One course's grades: the average in the course's colour, then graded work as a table and the rest as a list. */
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { CourseCover } from '@/components/course/CourseCover';
import { CourseTint } from '@/components/course/CourseTint';
import {
  COURSE_THUMBNAILS,
  courseThumbnailKey,
  type CourseThumbnailStyle,
} from '@/components/course/course-thumbnails';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getAssignmentStatus } from '../model/assignment-status';
import { getGradeRows, type StudentGradeRow } from '../model/grade-history';
import type { StudentAssignmentGrades, StudentLearningCourse } from '../model/types';
import type { StudentGradeHistory } from '../queries';
import { StudentDueDate } from './StudentDueDate';
import { sectionTitleClass } from './student-styles';

/** Rounded down, like the letter. */
const formatPercent = (percent: number) => `${String(Math.floor(percent))}%`;

function Average({
  average,
  total,
  colors,
}: {
  average: StudentAssignmentGrades['average'];
  total: number;
  colors: CourseThumbnailStyle;
}) {
  if (!average) {
    return (
      <div className="text-sm">
        <p className="font-semibold">No grades yet</p>
        <p className="text-neutral-700">Your average shows here after your first grade.</p>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4">
      <span className="relative grid size-24 shrink-0 place-items-center">
        <svg viewBox="0 0 96 96" aria-hidden="true" className="absolute inset-0 -rotate-90">
          <circle
            cx="48"
            cy="48"
            r="42"
            strokeWidth="9"
            className="fill-white stroke-neutral-200"
          />
          {/* `pathLength` makes the dash a percentage. */}
          <circle
            cx="48"
            cy="48"
            r="42"
            fill="none"
            strokeWidth="9"
            pathLength="100"
            strokeDasharray={`${String(average.percent)} 200`}
            className={colors.ring}
          />
        </svg>
        <span className="relative font-heading text-2xl font-semibold text-heading">
          {average.letter}
        </span>
      </span>
      <div className="text-sm">
        <p className="font-medium">Your average</p>
        <p className="font-heading text-2xl font-semibold text-heading">
          {formatPercent(average.percent)}
        </p>
        <p className="text-neutral-700">
          {average.gradedCount} of {total} graded
        </p>
      </div>
    </div>
  );
}

/**
 * Below 1024px a row is a small grid: title, grade and score on one line, the rest below. A grid
 * is no table to a screen reader, so the table roles are written out.
 */
const gradeRowClass =
  'max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_2.75rem_3rem] max-lg:items-center max-lg:gap-x-2 max-lg:gap-y-1 max-lg:px-4 max-lg:py-3 sm:max-lg:px-6';
const cellClass = 'text-left lg:px-4 lg:py-3 lg:first:pl-6 lg:last:pr-6';
const detailCellClass = cn(cellClass, 'max-lg:order-last max-lg:col-span-full');
const headClass = 'px-4 py-2.5 font-medium first:pl-6 last:pr-6';
const linkClass =
  'rounded-sm underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function GradedRow({
  deliveryId,
  row,
  colors,
}: {
  deliveryId: string;
  row: StudentGradeRow;
  colors: CourseThumbnailStyle;
}) {
  const { assignment, result, moduleTitle } = row;
  const { grade } = assignment;
  if (!grade) return null;
  const to = PATHS.student.assignment(deliveryId, assignment.id);
  const canImprove = grade.percent < 100 && assignment.canSubmit;

  return (
    <tr
      role="row"
      className={cn(
        gradeRowClass,
        'transition-colors hover:bg-neutral-100 motion-reduce:transition-none',
      )}
    >
      <th role="rowheader" scope="row" className={cellClass}>
        <Link to={to} className={cn(linkClass, 'wrap-break-word text-base font-semibold')}>
          {assignment.title}
        </Link>
        {moduleTitle && (
          <span className="block wrap-break-word font-normal text-neutral-600">{moduleTitle}</span>
        )}
      </th>
      <td role="cell" className={cn(detailCellClass, 'text-neutral-700 lg:whitespace-nowrap')}>
        {result && (
          <>
            {/* The column says it on a wide screen. */}
            <span className="lg:sr-only">Graded </span>
            {formatDate(result.gradedAt)}
          </>
        )}
      </td>
      <td
        role="cell"
        className={cn(detailCellClass, !result?.feedback && !canImprove && 'max-lg:hidden')}
      >
        {result?.feedback && (
          // Two lines keep a long table easy to scan. The assignment shows all of it.
          <p className="line-clamp-2 max-w-[70ch] wrap-break-word text-neutral-800">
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
            )}
          >
            Improve and resubmit
          </Link>
        )}
      </td>
      <td role="cell" className={cn(cellClass, 'text-center')}>
        <span
          className={cn(
            'inline-grid h-8 w-11 place-items-center rounded-lg font-heading text-base font-semibold text-neutral-900',
            colors.sky,
          )}
        >
          {grade.letter}
        </span>
      </td>
      <td
        role="cell"
        className={cn(cellClass, 'text-right font-heading text-base font-semibold tabular-nums')}
      >
        {formatPercent(grade.percent)}
      </td>
    </tr>
  );
}

function GradeTable({ labelId, children }: { labelId: string; children: ReactNode }) {
  return (
    <table
      role="table"
      aria-labelledby={labelId}
      className="w-full border-collapse text-sm max-lg:block"
    >
      <thead role="rowgroup" className="bg-neutral-100 text-left text-neutral-700 max-lg:sr-only">
        <tr role="row">
          <th role="columnheader" scope="col" className={cn(headClass, 'w-[30%]')}>
            Assignment
          </th>
          <th role="columnheader" scope="col" className={cn(headClass, 'w-36')}>
            Graded on
          </th>
          <th role="columnheader" scope="col" className={headClass}>
            Teacher feedback
          </th>
          <th role="columnheader" scope="col" className={cn(headClass, 'w-20 text-center')}>
            Grade
          </th>
          <th role="columnheader" scope="col" className={cn(headClass, 'w-24 text-right')}>
            Score
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="divide-y divide-border max-lg:block">
        {children}
      </tbody>
    </table>
  );
}

function WaitingRow({
  deliveryId,
  row,
  colors,
}: {
  deliveryId: string;
  row: StudentGradeRow;
  colors: CourseThumbnailStyle;
}) {
  const { assignment, moduleTitle } = row;
  const status = getAssignmentStatus(assignment);
  const to = PATHS.student.assignment(deliveryId, assignment.id);

  return (
    <li className="group relative isolate flex items-start gap-4 px-4 py-4 transition-colors hover:bg-neutral-100 motion-reduce:transition-none sm:px-6">
      <StudentDueDate dueAt={assignment.dueAt} overdue={status.label === 'Overdue'} />
      <div className="grid min-w-0 flex-1 gap-x-8 gap-y-3 lg:grid-cols-[2fr_3fr]">
        <div className="min-w-0">
          <h3 className="wrap-break-word font-sans text-base font-semibold">
            <Link
              to={to}
              className={cn(
                stretchedLinkClass,
                'group-hover:underline group-hover:underline-offset-4 focus-visible:after:-outline-offset-2',
              )}
            >
              {assignment.title}
            </Link>
          </h3>
          {moduleTitle && (
            <p className="mt-0.5 wrap-break-word text-sm text-neutral-600">{moduleTitle}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col items-start gap-1 text-sm">
          <Badge variant={status.variant}>{status.label}</Badge>
          <p className="wrap-break-word text-neutral-700">{status.line}</p>
        </div>
      </div>
      {/* The title link covers the row, so this is only a visual cue. */}
      <span
        aria-hidden="true"
        className={cn(
          'grid size-9 shrink-0 place-items-center self-center rounded-full text-neutral-900 max-sm:hidden',
          colors.sky,
        )}
      >
        <ArrowRight
          className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5"
          strokeWidth={2}
        />
      </span>
    </li>
  );
}

function GradePanel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      <h2 id={id} className={`${sectionTitleClass} border-b border-border px-4 py-3 sm:px-6`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function StudentGradeResults({
  course,
  history,
}: {
  course: StudentLearningCourse;
  history: StudentGradeHistory;
}) {
  const thumbnail = courseThumbnailKey(course.course);
  const colors = COURSE_THUMBNAILS[thumbnail];
  const rows = getGradeRows(history);
  const graded = rows.filter(({ assignment }) => assignment.grade);
  const waiting = rows.filter(({ assignment }) => !assignment.grade);

  return (
    <>
      <section
        aria-labelledby="student-grade-course"
        className="relative isolate flex flex-col gap-5 rounded-lg border border-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <CourseTint className={cn('opacity-50', colors.sky)} />
        <div className="flex min-w-0 items-center gap-4">
          <CourseCover thumbnail={thumbnail} className="size-14 shrink-0 rounded-lg sm:size-20" />
          <div className="min-w-0">
            <h2 id="student-grade-course" className={sectionTitleClass}>
              {course.course.title}
            </h2>
            <p className="mt-0.5 wrap-break-word text-sm text-neutral-700">
              {course.label} · {course.academicYear}
            </p>
          </div>
        </div>
        <div className="shrink-0 sm:max-w-72">
          <Average average={history.grades.average} total={rows.length} colors={colors} />
        </div>
      </section>
      {graded.length > 0 && (
        <GradePanel id="student-graded" title="Graded">
          <GradeTable labelId="student-graded">
            {graded.map((row) => (
              <GradedRow
                key={row.assignment.id}
                deliveryId={course.deliveryId}
                row={row}
                colors={colors}
              />
            ))}
          </GradeTable>
        </GradePanel>
      )}
      {waiting.length > 0 && (
        <GradePanel id="student-not-graded" title="Not graded yet">
          <ul aria-labelledby="student-not-graded" className="divide-y divide-border">
            {waiting.map((row) => (
              <WaitingRow
                key={row.assignment.id}
                deliveryId={course.deliveryId}
                row={row}
                colors={colors}
              />
            ))}
          </ul>
        </GradePanel>
      )}
    </>
  );
}
