import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { getAssignmentStatus } from '../model/assignment-status';
import { groupGradeRows, type StudentGradeRow } from '../model/grade-history';
import type { StudentGradeHistory } from '../queries';

const linkClass =
  'rounded-sm font-medium text-brand-navy underline underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40';

function GradeRow({ deliveryId, row }: { deliveryId: string; row: StudentGradeRow }) {
  const { assignment, result } = row;
  const status = getAssignmentStatus(assignment);
  const to = PATHS.student.assignment(deliveryId, assignment.id);
  const canImprove = assignment.grade && assignment.grade.percent < 100 && assignment.canSubmit;

  return (
    <li className="space-y-1.5 border-t border-gray-200 p-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <Link
          to={to}
          className={`${linkClass} inline-flex min-h-11 min-w-0 items-center font-semibold wrap-break-word`}
        >
          {assignment.title}
        </Link>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>
      <p className="text-gray-700">
        {assignment.grade ? <strong className="text-base">{status.line}</strong> : status.line}
        {result && <span className="text-gray-600"> · Graded {formatDate(result.gradedAt)}</span>}
      </p>
      {result?.feedback && (
        <p className="line-clamp-2 wrap-break-word text-gray-700">{result.feedback}</p>
      )}
      {(result?.feedback ?? canImprove) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {result?.feedback && (
            <Link
              to={to}
              aria-label={`Read more about ${assignment.title}`}
              className={`${linkClass} inline-flex min-h-11 items-center`}
            >
              Read more
            </Link>
          )}
          {canImprove && (
            <Link
              to={to}
              aria-label={`Improve and resubmit ${assignment.title}`}
              className={`${linkClass} inline-flex min-h-11 items-center`}
            >
              Improve and resubmit
            </Link>
          )}
        </p>
      )}
    </li>
  );
}

export function StudentGradeResults({
  deliveryId,
  history,
}: {
  deliveryId: string;
  history: StudentGradeHistory;
}) {
  return (
    <div className="space-y-3">
      {groupGradeRows(history).map(({ id, title, rows }) => (
        <details
          key={id}
          open
          className="group overflow-hidden rounded-lg border border-border bg-white"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 bg-gray-50 px-4 py-3 sm:px-6 text-sm font-semibold outline-none focus-visible:ring-4 focus-visible:ring-ring/40 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
            <ChevronDown
              className="size-4 shrink-0 -rotate-90 transition-transform group-open:rotate-0 motion-reduce:transition-none"
              aria-hidden="true"
            />
            <span className="min-w-0 wrap-break-word">{title}</span>
            <span className="ml-auto shrink-0 text-xs font-normal text-gray-600">
              {rows.filter(({ assignment }) => assignment.grade).length} of {rows.length} graded
            </span>
          </summary>
          <ul>
            {rows.map((row) => (
              <GradeRow key={row.assignment.id} deliveryId={deliveryId} row={row} />
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
