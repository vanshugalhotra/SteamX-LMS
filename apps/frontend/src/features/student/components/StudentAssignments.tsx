/** A course's assignments as links: all of them on the course page, one lesson's on the lesson page. */
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';
import { PATHS } from '@/lib/paths';
import { getAssignmentStatus } from '../model/assignment-status';
import type { StudentAssignmentSummary, StudentLearningModule } from '../model/types';
import { useStudentDeliveryAssignments } from '../queries';
import { StudentDueDate } from './StudentDueDate';
import { sectionTitleClass } from './student-styles';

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
    <ul className="grid gap-3">
      {assignments.map((assignment) => {
        const { label, variant, line } = getAssignmentStatus(assignment);
        const anchor = anchorTitles?.get(assignment.lessonId ?? assignment.moduleId ?? '');
        return (
          <li key={assignment.id}>
            <Link
              to={PATHS.student.assignment(deliveryId, assignment.id)}
              className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-white p-4 outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40"
            >
              <StudentDueDate dueAt={assignment.dueAt} overdue={label === 'Overdue'} />
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word text-sm font-semibold">
                  {assignment.title}
                </span>
                <span className="mt-0.5 block wrap-break-word text-xs text-gray-600">
                  {[anchor, line].filter(Boolean).join(' · ')}
                </span>
              </span>
              <Badge variant={variant}>{label}</Badge>
              <ArrowRight className="size-4 shrink-0 text-gray-600" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StudentCourseAssignments({
  deliveryId,
  modules,
}: {
  deliveryId: string;
  modules: StudentLearningModule[];
}) {
  const query = useStudentDeliveryAssignments(deliveryId);
  if (!query.data) {
    return query.isError ? (
      <ErrorState
        error={query.error}
        context="We couldn't load your assignments."
        onRetry={() => void query.refetch()}
      />
    ) : null;
  }
  if (query.data.length === 0) return null;

  const anchorTitles = new Map(
    modules.flatMap((module) => [module, ...module.lessons]).map(({ id, title }) => [id, title]),
  );
  const toDo = query.data.filter((item) => item.submissionState === 'NOT_SUBMITTED');
  const finished = query.data.filter((item) => item.submissionState !== 'NOT_SUBMITTED');

  return (
    <section aria-labelledby="student-course-assignments" className="space-y-3">
      <h2 id="student-course-assignments" className={sectionTitleClass}>
        Assignments
      </h2>
      {toDo.length > 0 ? (
        <AssignmentLinks deliveryId={deliveryId} assignments={toDo} anchorTitles={anchorTitles} />
      ) : (
        <p className="text-sm text-gray-600">Nothing to do right now.</p>
      )}
      {finished.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer rounded-lg py-3 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring/40">
            {finished.length} submitted or graded
          </summary>
          <div className="mt-2">
            <AssignmentLinks
              deliveryId={deliveryId}
              assignments={finished}
              anchorTitles={anchorTitles}
            />
          </div>
        </details>
      )}
    </section>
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
    <section aria-labelledby="student-lesson-assignments" className="space-y-3">
      <h2 id="student-lesson-assignments" className={sectionTitleClass}>
        {assignments.length === 1 ? 'Assignment' : 'Assignments'} for this lesson
      </h2>
      <AssignmentLinks deliveryId={deliveryId} assignments={assignments} />
    </section>
  );
}
