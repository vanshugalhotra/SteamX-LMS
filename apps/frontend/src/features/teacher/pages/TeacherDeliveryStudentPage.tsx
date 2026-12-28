/** Read-only: how one student is doing in a delivery, lesson by lesson and assignment by assignment. */
import { Link, useLocation, useParams } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { RecordError } from '@/components/ui/record-error';
import { SteamxIdCell } from '@/features/admin/users/components/SteamxIdCell';
import { getReturnPath } from '@/features/auth/model/redirects';
import type {
  StudentAssignmentProgress,
  StudentLessonProgress,
  StudentProgressDetail,
} from '@/features/deliveries/model/types';
import { useStudentProgress } from '@/features/deliveries/queries';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { formatDate } from '@/lib/date-helper';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';

/** Lessons arrive in module order, so a new title starts a new module. */
function groupByModule(lessons: StudentLessonProgress[]) {
  const modules: { title: string; lessons: StudentLessonProgress[] }[] = [];
  for (const lesson of lessons) {
    const current = modules.at(-1);
    if (current?.title === lesson.moduleTitle) current.lessons.push(lesson);
    else modules.push({ title: lesson.moduleTitle, lessons: [lesson] });
  }
  return modules;
}

/** Soonest due date first. Assignments without one come last. */
function sortByDueDate(assignments: StudentAssignmentProgress[]) {
  const time = ({ dueAt }: StudentAssignmentProgress) =>
    dueAt === null ? Number.MAX_SAFE_INTEGER : new Date(dueAt).getTime();
  return [...assignments].sort((a, b) => time(a) - time(b));
}

function AssignmentStatus({ assignment }: { assignment: StudentAssignmentProgress }) {
  // The API also marks overdue work as late, so check for a submission first.
  if (assignment.isOverdue) return <Badge variant="warning">Overdue</Badge>;
  if (assignment.status === 'NOT_SUBMITTED') return <Badge variant="neutral">Not submitted</Badge>;
  return (
    <>
      {assignment.isLate && <Badge variant="warning">Submitted late</Badge>}
      {assignment.status === 'GRADED' ? (
        <Badge variant="success">Graded</Badge>
      ) : (
        !assignment.isLate && <Badge variant="neutral">Submitted</Badge>
      )}
    </>
  );
}

function LessonsSection({ lessons }: { lessons: StudentLessonProgress[] }) {
  const completed = lessons.filter((lesson) => lesson.completed).length;

  return (
    <section aria-labelledby="student-lessons-title" className="space-y-3">
      <div>
        <h2 id="student-lessons-title" className="text-base font-semibold">
          Lessons
        </h2>
        <p className="text-sm text-neutral-600">
          {lessons.length === 0
            ? 'No lessons released yet.'
            : `${String(completed)} of ${String(lessons.length)} released lessons completed`}
        </p>
      </div>
      {groupByModule(lessons).map((module, index) => (
        <div key={index} className="rounded-lg border border-border px-4 py-3">
          <h3 className="text-sm font-semibold">{module.title}</h3>
          <ul className="mt-1 divide-y divide-border">
            {module.lessons.map((lesson, lessonIndex) => (
              <li
                key={lessonIndex}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm"
              >
                <span className="min-w-0">{lesson.lessonTitle}</span>
                <span className="text-neutral-600">
                  {lesson.completedAt
                    ? `Completed ${formatDate(lesson.completedAt)}`
                    : 'Not completed'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function AssignmentsSection({
  deliveryId,
  assignments,
}: {
  deliveryId: string;
  assignments: StudentAssignmentProgress[];
}) {
  const returnState = useReturnState();
  return (
    <section aria-labelledby="student-assignments-title" className="space-y-3">
      <h2 id="student-assignments-title" className="text-base font-semibold">
        Assignments
      </h2>
      {assignments.length === 0 ? (
        <p className="text-sm text-neutral-600">No assignments yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border px-4">
          {sortByDueDate(assignments).map((assignment) => (
            <li
              key={assignment.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm"
            >
              <div className="min-w-0">
                <Link
                  to={PATHS.teacher.deliveryAssignment(deliveryId, assignment.id)}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {assignment.title}
                </Link>
                <p className="text-neutral-600">
                  {assignment.dueAt ? `Due ${formatDate(assignment.dueAt)}` : 'No due date'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AssignmentStatus assignment={assignment} />
                {assignment.gradePercent !== null && (
                  <span className="font-semibold">
                    {assignment.gradePercent}% · {assignment.level}
                  </span>
                )}
                {assignment.submissionId && (
                  <ButtonLink
                    to={PATHS.teacher.teacherSubmissionDetail(
                      deliveryId,
                      assignment.id,
                      assignment.submissionId,
                    )}
                    state={returnState}
                    variant="secondary"
                    size="sm"
                    aria-label={`View answers for ${assignment.title}`}
                  >
                    View answers
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StudentDetails({
  deliveryId,
  student,
}: {
  deliveryId: string;
  student: StudentProgressDetail;
}) {
  return (
    <div className="space-y-8">
      <p className="flex flex-wrap items-center gap-x-4 text-sm text-neutral-600">
        <SteamxIdCell steamxId={student.steamxId} />
        <span>
          {student.classSection.className} - {student.classSection.sectionName}
        </span>
      </p>
      <LessonsSection lessons={student.lessons} />
      <AssignmentsSection deliveryId={deliveryId} assignments={student.assignments} />
    </div>
  );
}

export function TeacherDeliveryStudentPage() {
  const { id = '', studentId = '' } = useParams();
  const progress = useStudentProgress(id, studentId);
  const student = progress.data;
  const error = getLoadError(progress);
  const backTo = getReturnPath(useLocation().state) ?? PATHS.teacher.deliveryStudents(id);
  const fromDashboard = isTeacherDashboard(backTo);

  let content;
  if (error) {
    content = (
      <RecordError
        resource="Student"
        error={error}
        backTo={backTo}
        backLabel={fromDashboard ? 'Back to dashboard' : 'Back to students'}
        onRetry={() => void progress.refetch()}
      />
    );
  } else if (!student) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-neutral-600">
        Loading student…
      </p>
    );
  } else {
    content = <StudentDetails deliveryId={id} student={student} />;
  }

  return (
    <FormPageLayout
      title={student?.name ?? 'Student'}
      subtitle="Progress in this delivery. Only released lessons and published assignments are counted."
      backTo={backTo}
      backLabel={fromDashboard ? 'Dashboard' : 'Students'}
    >
      {content}
    </FormPageLayout>
  );
}
