import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { getErrorMessage } from '@/lib/api-errors';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { StudentPageNotice } from '../components/StudentPageNotice';
import { AssignmentResult } from '../components/submission/AssignmentResult';
import { SubmissionForm } from '../components/submission/SubmissionForm';
import { SubmittedAnswers } from '../components/submission/SubmittedAnswers';
import { TextWithLinks } from '../components/TextWithLinks';
import { findAssignmentAnchor } from '../model/assignment-anchor';
import { getAssignmentDetailStatus } from '../model/assignment-status';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import type { StudentAssignmentDetail } from '../model/types';
import {
  useAllStudentCourses,
  useStudentAssignmentDetail,
  useStudentDeliveryOutline,
} from '../queries';

const BACK_TO_ASSIGNMENTS = { label: 'Back to assignments', to: PATHS.student.assignments };
const linkClass =
  'font-medium text-brand-navy underline underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40';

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

function Instructions({ description, rubric }: StudentAssignmentDetail) {
  if (!description && !rubric?.length) return null;
  return (
    <section
      aria-labelledby="assignment-instructions-title"
      className="rounded-3xl border border-gray-200 bg-gray-50 p-5 sm:p-6"
    >
      <h2 id="assignment-instructions-title" className="text-lg font-semibold">
        Instructions
      </h2>
      {description && (
        <p className="mt-2 text-sm leading-6 whitespace-pre-wrap wrap-break-word text-gray-700">
          <TextWithLinks text={description} />
        </p>
      )}
      {rubric && rubric.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Rubric</h3>
          <ul className="mt-2 grid gap-2">
            {rubric.map(({ name, description: details }) => (
              <li key={name} className="text-sm">
                <span className="font-medium">{name}</span>
                {details && <span className="block text-xs text-gray-600">{details}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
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

  const problem = error ? getCourseProblem(error) : null;
  // A failed background reload keeps the page. Lost access does not, unless work would be lost.
  if (error && (!detail || (problem !== 'failed' && !hasUnsent))) {
    if (problem === 'ended') {
      return (
        <StudentPageNotice
          title={course?.course.title ?? 'Access ended'}
          message={ACCESS_ENDED_MESSAGE}
          back={BACK_TO_ASSIGNMENTS}
        />
      );
    }
    if (problem === 'missing') {
      return (
        <StudentPageNotice
          title="We can't find this assignment"
          message="Check the link, or open it from your assignments."
          back={BACK_TO_ASSIGNMENTS}
        />
      );
    }
    return (
      <StudentPageNotice
        title="We couldn't load this assignment"
        message={getErrorMessage(error)}
        back={BACK_TO_ASSIGNMENTS}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  if (!detail) {
    return (
      <div
        role="status"
        aria-label="Loading assignment"
        className="h-72 animate-pulse rounded-3xl bg-gray-100"
      />
    );
  }

  const { submission } = detail;
  const status = getAssignmentDetailStatus(detail);
  const { module, lesson } = findAssignmentAnchor(modules, detail);
  const context = [course?.course.title, course?.label, module?.title].filter(Boolean).join(' · ');
  const facts = [
    detail.dueAt ? `Due ${formatDateTime(detail.dueAt)}` : 'No due date',
    plural(detail.items.length, 'question'),
    detail.allowResubmission ? 'You can resubmit' : 'You can submit once',
  ];

  return (
    <section className="space-y-5" aria-labelledby="assignment-detail-title">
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
      <header className="space-y-2">
        <h1
          id="assignment-detail-title"
          tabIndex={-1}
          className="wrap-break-word text-2xl font-bold"
        >
          {detail.title}
        </h1>
        {(context || lesson) && (
          <p className="text-sm text-gray-600">
            {context}
            {context && lesson && ' · '}
            {lesson && (
              <Link to={PATHS.student.lesson(deliveryId, lesson.id)} className={linkClass}>
                {lesson.title}
              </Link>
            )}
          </p>
        )}
        <p className="text-sm text-gray-700">{facts.join(' · ')}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <Badge variant={status.variant}>{status.label}</Badge>
          {status.line}
        </p>
      </header>

      {submission?.grade && <AssignmentResult grade={submission.grade} rubric={detail.rubric} />}
      <Instructions {...detail} />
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
