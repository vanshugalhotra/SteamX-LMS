import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { StudentCourseProblem } from '../components/StudentCourseProblem';
import { AssignmentHeader } from '../components/submission/AssignmentHeader';
import { AssignmentInstructions } from '../components/submission/AssignmentInstructions';
import { AssignmentResult } from '../components/submission/AssignmentResult';
import { SubmissionForm } from '../components/submission/SubmissionForm';
import { SubmittedAnswers } from '../components/submission/SubmittedAnswers';
import { findAssignmentAnchor } from '../model/assignment-anchor';
import { getAssignmentDetailStatus } from '../model/assignment-status';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import {
  useAllStudentCourses,
  useStudentAssignmentDetail,
  useStudentDeliveryOutline,
} from '../queries';
import { loadingClass, pageClass } from '../components/student-styles';

const linkClass =
  'font-medium text-secondary underline underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40';

/** Takes the focus: the Submit button the student pressed is gone or far below. */
function SubmitNotice({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div ref={ref} tabIndex={-1} className="scroll-mt-24 outline-none">
      <Alert
        variant="success"
        action={
          <Link to={PATHS.student.assignments} className={linkClass}>
            Back to assignments
          </Link>
        }
      >
        {message}
      </Alert>
    </div>
  );
}

export function StudentAssignmentDetailPage() {
  const { deliveryId = '', assignmentId = '' } = useParams();
  // Keyed, so the banner, answers and files of one assignment never carry into the next.
  return (
    <AssignmentDetail
      key={`${deliveryId}/${assignmentId}`}
      deliveryId={deliveryId}
      assignmentId={assignmentId}
    />
  );
}

function AssignmentDetail({
  deliveryId,
  assignmentId,
}: {
  deliveryId: string;
  assignmentId: string;
}) {
  const detailQuery = useStudentAssignmentDetail(deliveryId, assignmentId);
  // Course and lesson names are extra: the assignment works without them.
  const modules = useStudentDeliveryOutline(deliveryId).data?.modules ?? [];
  const course = useAllStudentCourses().data?.find((item) => item.deliveryId === deliveryId);
  const [notice, setNotice] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [hasUnsent, setHasUnsent] = useState(false);
  const { data: detail, error } = detailQuery;
  const title = detail?.title;
  // No dependencies: the layout resets the title on every navigation.
  useEffect(() => {
    if (title) document.title = `${title} · Assignments · STEAMX LMS`;
  });

  const problem = error ? getCourseProblem(error) : null;
  // A failed background reload keeps the page. Lost access does not, unless work would be lost.
  if (error && (!detail || (problem !== 'failed' && !hasUnsent))) {
    return (
      <StudentCourseProblem
        page="assignment"
        deliveryId={deliveryId}
        error={error}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  if (!detail) {
    return (
      <div role="status" aria-label="Loading assignment" className={pageClass}>
        <div className={`${loadingClass} h-5 w-48`} />
        <div className={`${loadingClass} h-48`} />
        <div className={`${loadingClass} h-40`} />
        <div className={`${loadingClass} h-72`} />
      </div>
    );
  }

  const { submission } = detail;
  const status = getAssignmentDetailStatus(detail);
  const { module, lesson } = findAssignmentAnchor(modules, detail);
  const context = [course?.course.title, course?.label, module?.title].filter(Boolean).join(' · ');

  return (
    <section className={pageClass} aria-labelledby="assignment-detail-title">
      <Breadcrumb
        items={[{ label: 'Assignments', to: PATHS.student.assignments }, { label: detail.title }]}
      />
      {notice && <SubmitNotice key={notice} message={notice} />}
      {problem && problem !== 'failed' && (
        <Alert variant="warning">
          {problem === 'ended' ? ACCESS_ENDED_MESSAGE : 'This assignment is no longer available.'}{' '}
          What you added is still here.
        </Alert>
      )}
      <AssignmentHeader
        titleId="assignment-detail-title"
        title={detail.title}
        thumbnail={course && courseThumbnailKey(course.course)}
        context={
          <>
            {context}
            {context && lesson && ' · '}
            {lesson && (
              <Link to={PATHS.student.lesson(deliveryId, lesson.id)} className={linkClass}>
                {lesson.title}
              </Link>
            )}
          </>
        }
        // The grade has its own panel right below.
        status={submission?.grade ? { ...status, line: undefined } : status}
        dueAt={detail.dueAt}
        dueText={detail.dueAt ? formatDateTime(detail.dueAt) : 'No due date'}
        questionCount={detail.items.length}
        allowResubmission={detail.allowResubmission}
        closed={submission !== null && !detail.canSubmit}
      />

      {submission?.grade && <AssignmentResult grade={submission.grade} rubric={detail.rubric} />}
      <AssignmentInstructions description={detail.description} rubric={detail.rubric} />
      {submission && !detail.canSubmit && !hasUnsent ? (
        <SubmittedAnswers deliveryId={deliveryId} detail={detail} submission={submission} />
      ) : (
        <SubmissionForm
          key={formKey}
          deliveryId={deliveryId}
          detail={detail}
          onSubmitted={(submittedAt) => {
            setNotice(`Submitted ${formatDateTime(submittedAt)}`);
            setHasUnsent(false);
            setFormKey((key) => key + 1);
          }}
          onAlreadySubmitted={() => {
            setNotice('You already submitted this work.');
            // The work can't be sent again, so show what was.
            void detailQuery.refetch().then(() => {
              setHasUnsent(false);
            });
          }}
          onRefresh={async () => (await detailQuery.refetch()).data}
          onUnsentChange={setHasUnsent}
        />
      )}
    </section>
  );
}
