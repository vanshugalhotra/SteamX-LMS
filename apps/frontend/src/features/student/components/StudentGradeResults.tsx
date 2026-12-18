import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import type {
  StudentAssignmentGrades,
  StudentAssignmentSubmissionState,
  StudentLearningOutline,
} from '../model/types';
import {
  formatGradePercent,
  groupStudentGradeRows,
  type StudentGradeModuleGroup,
  type StudentGradeRow,
} from '../model/grade-history';

function statusLabel(state: StudentAssignmentSubmissionState, hasGrade: boolean) {
  if (hasGrade) return null;
  if (state === 'NOT_SUBMITTED') return 'Not submitted';
  if (state === 'GRADED') return 'Grade details unavailable';
  return 'Submitted · awaiting grade';
}

function GradeTableRow({ row }: { row: StudentGradeRow }) {
  const status = statusLabel(row.submissionState, Boolean(row.grade));
  const percentage = row.grade?.percent;

  return (
    <tr className="border-t border-gray-200 text-sm max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-5 max-lg:gap-y-3 max-lg:px-4 max-lg:py-4">
      <td className="w-[36%] p-4 align-middle max-lg:col-span-2 max-lg:w-auto max-lg:p-0">
        <div className="font-semibold text-gray-900">{row.title}</div>
        {status && (
          <span className="mt-1 inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
            {status}
          </span>
        )}
      </td>
      <td className="w-[23%] p-4 align-middle max-lg:w-auto max-lg:p-0">
        <span className="mb-1 block text-xs text-gray-500 lg:hidden">Percentage</span>
        {percentage === undefined ? (
          <span className="text-gray-500">—</span>
        ) : (
          <div className="flex items-center gap-2">
            <span
              role="progressbar"
              aria-label={`${row.title} percentage`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
              className="h-2 w-14 shrink-0 overflow-hidden rounded-full bg-gray-100"
            >
              <span
                className="block h-full rounded-full bg-brand-teal"
                style={{ width: `${String(Math.min(100, Math.max(0, percentage)))}%` }}
              />
            </span>
            <strong className="whitespace-nowrap">{formatGradePercent(percentage)}</strong>
          </div>
        )}
      </td>
      <td className="w-[17%] p-4 align-middle max-lg:w-auto max-lg:p-0">
        <span className="mb-1 block text-xs text-gray-500 lg:hidden">Result</span>
        {row.grade ? (
          <div className="flex items-center gap-2">
            <strong className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-sun text-sm">
              {row.grade.letter}
            </strong>
            <span className="min-w-0 text-xs text-gray-700">{row.grade.level}</span>
          </div>
        ) : (
          <span className="text-gray-500">—</span>
        )}
      </td>
      <td className="w-[24%] min-w-44 p-4 align-middle max-lg:col-span-2 max-lg:w-auto max-lg:min-w-0 max-lg:p-0">
        <span className="mb-1 block text-xs text-gray-500 lg:hidden">Feedback</span>
        {row.grade?.feedback ? (
          <details className="group min-w-0">
            <summary className="cursor-pointer list-none rounded-md text-left text-xs leading-relaxed text-gray-700 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
              <span className="line-clamp-2 group-open:line-clamp-none">{row.grade.feedback}</span>
            </summary>
          </details>
        ) : (
          <span className="text-xs text-gray-500">{row.grade ? 'No feedback' : '—'}</span>
        )}
      </td>
    </tr>
  );
}

function ModuleTableSection({ group }: { group: StudentGradeModuleGroup }) {
  const [open, setOpen] = useState(true);
  const contentId = useId();
  const gradedCount = group.rows.filter((row) => row.grade).length;

  return (
    <>
      <tbody>
        <tr className="bg-gray-50">
          <th colSpan={4} scope="rowgroup" className="px-4 py-3 text-left">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={contentId}
              onClick={() => {
                setOpen((current) => !current);
              }}
              className="flex w-full items-center gap-2 rounded-md text-sm font-semibold text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <ChevronDown
                className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${
                  open ? '' : '-rotate-90'
                }`}
                aria-hidden="true"
              />
              <span>{group.title}</span>
              <span className="ml-auto text-xs font-normal text-gray-600">
                {gradedCount} of {group.rows.length} graded
              </span>
            </button>
          </th>
        </tr>
      </tbody>
      <tbody id={contentId}>
        {open && group.rows.map((row) => <GradeTableRow key={row.id} row={row} />)}
      </tbody>
    </>
  );
}

export function StudentGradeResults({
  rows,
  average,
  outline,
  courseTitle,
}: {
  rows: StudentGradeRow[];
  average: StudentAssignmentGrades['average'];
  outline: StudentLearningOutline;
  courseTitle: string;
}) {
  const groups = groupStudentGradeRows(rows, outline);

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 px-5 py-10 text-center">
        <h2 className="font-semibold text-gray-900">No assignments to show</h2>
        <p className="mt-1 text-sm text-gray-600">
          Assignments and their grades will appear here when available.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {!average && (
        <Alert variant="info">
          No grades yet. Submitted and not-submitted assignments are shown below and are not
          included in a course average.
        </Alert>
      )}
      <div className="overflow-hidden rounded-[20px] border border-gray-200 bg-white shadow-sm sm:rounded-3xl">
        <div className="overflow-x-auto">
          <table
            className="w-full border-collapse text-left"
            aria-label={`Grade history for ${courseTitle}`}
          >
            <caption className="sr-only">
              Assignment results grouped by module for {courseTitle}
            </caption>
            <thead className="bg-white text-xs font-semibold uppercase tracking-wide text-gray-600 max-lg:hidden">
              <tr>
                <th scope="col" className="w-[36%] px-4 py-3">
                  Assignment
                </th>
                <th scope="col" className="w-[23%] px-4 py-3">
                  Percentage
                </th>
                <th scope="col" className="w-[17%] px-4 py-3">
                  Result
                </th>
                <th scope="col" className="w-[24%] px-4 py-3">
                  Feedback
                </th>
              </tr>
            </thead>
            {groups.map((group) => (
              <ModuleTableSection key={group.id} group={group} />
            ))}
            {average && (
              <tfoot className="border-t-2 border-brand-teal bg-teal-50">
                <tr className="max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-5 max-lg:gap-y-2 max-lg:px-4 max-lg:py-4">
                  <th
                    scope="row"
                    className="p-4 text-sm font-semibold max-lg:col-span-2 max-lg:p-0"
                  >
                    Course average
                  </th>
                  <td className="p-4 text-sm font-semibold max-lg:p-0">
                    <span className="mb-1 block text-xs font-normal text-gray-500 lg:hidden">
                      Percentage
                    </span>
                    {formatGradePercent(average.percent)}
                  </td>
                  <td className="p-4 text-sm font-semibold max-lg:p-0">
                    <span className="mb-1 block text-xs font-normal text-gray-500 lg:hidden">
                      Result
                    </span>
                    <span>{average.letter}</span>
                    <span className="ml-1 text-xs font-normal text-gray-700">{average.level}</span>
                  </td>
                  <td className="p-4 text-xs text-gray-600 max-lg:col-span-2 max-lg:p-0">
                    {average.gradedCount} graded
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      <p className="px-1 text-xs text-gray-600">
        Only graded assignments count toward the course average.
      </p>
    </div>
  );
}
