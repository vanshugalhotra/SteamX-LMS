/** A course's assignments as links: all of them on the course page, one lesson's on the lesson page. */
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getAssignmentStatus } from '../model/assignment-status';
import type { StudentAssignmentSummary, StudentLearningOutline } from '../model/types';
import { useStudentDeliveryAssignments } from '../queries';
import { StudentDueDate } from './StudentDueDate';
import { loadingClass, sectionTitleClass } from './student-styles';

function AssignmentLinks({
  deliveryId,
  assignments,
  anchorTitles,
}: {
  deliveryId: string;
  assignments: StudentAssignmentSummary[];
  /** Lesson and module titles by id. Left out where the page already shows the lesson. */
  anchorTitles?: Map<string, string>;
}) {
  return (
    <ul className="p-2">
      {assignments.map((assignment) => {
        const { label, variant, line } = getAssignmentStatus(assignment);
        const anchor = anchorTitles?.get(assignment.lessonId ?? assignment.moduleId ?? '');
        return (
          <li key={assignment.id}>
            <Link
              to={PATHS.student.assignment(deliveryId, assignment.id)}
              className="group flex min-h-16 min-w-0 items-start gap-3 rounded-lg p-2 text-xs transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              <StudentDueDate dueAt={assignment.dueAt} overdue={label === 'Overdue'} />
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word text-sm font-semibold text-neutral-900">
                  {assignment.title}
                </span>
                {anchor && (
                  <span className="mt-0.5 block wrap-break-word text-neutral-600">{anchor}</span>
                )}
                <span
                  className={cn(
                    'mt-0.5 block wrap-break-word',
                    label === 'Overdue' ? 'font-medium text-danger-ink' : 'text-neutral-700',
                  )}
                >
                  {line}
                </span>
                {/* The due date already says that work is to do. */}
                {label !== 'To do' && (
                  <Badge variant={variant} className="mt-1.5">
                    {label}
                  </Badge>
                )}
              </span>
              <ArrowRight
                className="size-4 shrink-0 self-center text-neutral-900 transition-transform motion-safe:group-hover:translate-x-0.5"
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const panelClass = 'min-w-0 overflow-hidden rounded-lg border border-border bg-white';
const panelTitleClass = `${sectionTitleClass} border-b border-border px-4 py-3`;

/** The side column of the course page. A course without assignments has no such column. */
export function StudentCourseAssignments({ outline }: { outline: StudentLearningOutline }) {
  const { deliveryId, modules } = outline;
  const query = useStudentDeliveryAssignments(deliveryId);
  if (!query.data) {
    return (
      <aside aria-label="Assignments" className="min-w-0">
        {query.isError ? (
          <ErrorState
            error={query.error}
            context="We couldn't load your assignments."
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div
            role="status"
            aria-label="Loading your assignments"
            className={`${loadingClass} h-32`}
          />
        )}
      </aside>
    );
  }
  if (query.data.length === 0) return null;

  const anchorTitles = new Map(
    modules.flatMap((module) => [module, ...module.lessons]).map(({ id, title }) => [id, title]),
  );
  const toDo = query.data.filter((item) => item.submissionState === 'NOT_SUBMITTED');
  const finished = query.data.filter((item) => item.submissionState !== 'NOT_SUBMITTED');

  return (
    <aside aria-labelledby="student-course-assignments" className={panelClass}>
      <h2 id="student-course-assignments" className={panelTitleClass}>
        {toDo.length > 0 ? `Assignments to do · ${String(toDo.length)}` : 'Assignments'}
      </h2>
      {toDo.length > 0 ? (
        <AssignmentLinks deliveryId={deliveryId} assignments={toDo} anchorTitles={anchorTitles} />
      ) : (
        <p className="flex items-center gap-3 p-4 text-sm text-neutral-600">
          <PortalIcon
            name="assignments"
            tone="fill-neutral-300"
            className="size-10 [&>svg]:size-8"
          />
          Nothing to do right now.
        </p>
      )}
      {finished.length > 0 && (
        <details className="group/finished border-t border-border">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
            {finished.length} submitted or graded
            <ChevronDown
              className="size-5 text-neutral-600 transition-transform group-open/finished:rotate-180 motion-reduce:transition-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </summary>
          <AssignmentLinks
            deliveryId={deliveryId}
            assignments={finished}
            anchorTitles={anchorTitles}
          />
        </details>
      )}
    </aside>
  );
}

/** Extra to the lesson: shows nothing while loading, on an error, or when the lesson has no work. */
export function StudentLessonAssignments({
  deliveryId,
  lessonId,
}: {
  deliveryId: string;
  lessonId: string;
}) {
  const assignments = useStudentDeliveryAssignments(deliveryId).data?.filter(
    (assignment) => assignment.lessonId === lessonId,
  );
  if (!assignments?.length) return null;

  return (
    <section aria-labelledby="student-lesson-assignments" className={panelClass}>
      <h2 id="student-lesson-assignments" className={panelTitleClass}>
        {assignments.length === 1 ? 'Assignment' : 'Assignments'} for this lesson
      </h2>
      <AssignmentLinks deliveryId={deliveryId} assignments={assignments} />
    </section>
  );
}
