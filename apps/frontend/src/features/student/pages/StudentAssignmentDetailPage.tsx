import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import {
  useStudentAssignmentDetail,
  useStudentCourses,
  useStudentDeliveryOutline,
} from '../queries';

function isApiStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

function formatDueDate(value: string | null) {
  if (!value) return 'No due date';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function submissionLabel(detail: {
  submission: { state: 'SUBMITTED' | 'GRADED' } | null;
  dueAt: string | null;
  isLate: boolean;
  canSubmit: boolean;
}) {
  if (detail.submission?.state === 'GRADED') return 'Graded';
  if (detail.submission?.state === 'SUBMITTED')
    return detail.isLate ? 'Submitted late' : 'Submitted';
  if (detail.dueAt && new Date(detail.dueAt).getTime() < Date.now() && !detail.canSubmit) {
    return 'Closed';
  }
  return 'Not started';
}

export function StudentAssignmentDetailPage() {
  const { deliveryId = '', assignmentId = '' } = useParams();
  const detailQuery = useStudentAssignmentDetail(deliveryId, assignmentId);
  const outlineQuery = useStudentDeliveryOutline(deliveryId);
  const coursesQuery = useStudentCourses(1);
  const detail = detailQuery.data;
  const course = coursesQuery.data?.items.find((item) => item.deliveryId === deliveryId);

  const retry = () => {
    void Promise.all([detailQuery.refetch(), outlineQuery.refetch(), coursesQuery.refetch()]);
  };

  if (!deliveryId || !assignmentId) {
    return (
      <section className="space-y-4" aria-labelledby="assignment-detail-title">
        <h1 id="assignment-detail-title" tabIndex={-1} className="text-[22px] font-semibold">
          Assignment unavailable
        </h1>
        <Alert>This assignment link is missing required route information.</Alert>
        <Link
          to={PATHS.student.assignments}
          className="inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to assignments
        </Link>
      </section>
    );
  }

  if (detailQuery.isPending || outlineQuery.isPending || coursesQuery.isPending) {
    return (
      <section aria-labelledby="assignment-detail-loading" className="space-y-4">
        <div
          id="assignment-detail-loading"
          role="status"
          aria-label="Loading assignment"
          className="h-72 animate-pulse rounded-3xl bg-gray-100"
        />
      </section>
    );
  }

  if (isApiStatus(detailQuery.error, 403) || isApiStatus(outlineQuery.error, 403)) {
    return (
      <section className="space-y-4" aria-labelledby="assignment-detail-title">
        <h1 id="assignment-detail-title" tabIndex={-1} className="text-[22px] font-semibold">
          Assignment access unavailable
        </h1>
        <Alert>
          <span className="inline-flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            This course subscription is inactive or expired.
          </span>
        </Alert>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </section>
    );
  }

  if (course?.subscriptionActive === false) {
    return (
      <section className="space-y-4" aria-labelledby="assignment-detail-title">
        <h1 id="assignment-detail-title" tabIndex={-1} className="text-[22px] font-semibold">
          Assignment access unavailable
        </h1>
        <Alert>
          <span className="inline-flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            This course subscription is inactive or expired.
          </span>
        </Alert>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </section>
    );
  }

  if (isApiStatus(detailQuery.error, 404) || isApiStatus(outlineQuery.error, 404)) {
    return (
      <section className="space-y-4" aria-labelledby="assignment-detail-title">
        <h1 id="assignment-detail-title" tabIndex={-1} className="text-[22px] font-semibold">
          Assignment unavailable
        </h1>
        <Alert>This assignment or delivery could not be found.</Alert>
        <Link
          to={PATHS.student.assignments}
          className="inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to assignments
        </Link>
      </section>
    );
  }

  if (detailQuery.error || outlineQuery.error || !detail) {
    const error = detailQuery.error ?? outlineQuery.error;
    return (
      <section className="space-y-4" aria-labelledby="assignment-detail-title">
        <h1 id="assignment-detail-title" tabIndex={-1} className="text-[22px] font-semibold">
          Assignment unavailable
        </h1>
        <Alert>
          {error
            ? `We couldn't load this assignment. ${getErrorMessage(error)}`
            : 'The assignment could not be loaded.'}
        </Alert>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </section>
    );
  }

  const outline = outlineQuery.data;
  const module = outline.modules.find((item) => item.id === detail.moduleId);
  const lesson = module?.lessons.find((item) => item.id === detail.lessonId);
  const answeredItemIds = new Set([
    ...(detail.submission?.answers
      .filter((answer) => answer.answerText !== null || answer.selectedOptionId !== null)
      .map((answer) => answer.itemId) ?? []),
    ...(detail.submission?.files.map((file) => file.itemId) ?? []),
  ]);
  const answeredCount = detail.items.filter((item) => answeredItemIds.has(item.id)).length;
  const totalCount = detail.items.length;
  const progress = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const stateLabel = submissionLabel(detail);
  const closed = stateLabel === 'Closed';
  const itemTypes = [...new Set(detail.items.map((item) => item.type))];

  return (
    <section className="space-y-5" aria-labelledby="assignment-detail-title">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
        <Link
          to={PATHS.student.assignments}
          className="rounded outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          Assignments
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-gray-900">{detail.title}</span>
      </nav>
      <Link
        to={PATHS.student.assignments}
        className="inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-brand-navy outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to assignments
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="assignment-detail-title" tabIndex={-1} className="text-2xl font-bold">
            {detail.title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            {[course?.course.title, course?.label, module?.title, lesson?.title]
              .filter(Boolean)
              .join(' · ') || 'Course assignment'}
          </p>
        </div>
        <Badge
          variant={
            detail.submission?.state === 'GRADED'
              ? 'success'
              : detail.isLate || closed
                ? 'danger'
                : detail.submission?.state === 'SUBMITTED'
                  ? 'neutral'
                  : 'warning'
          }
        >
          {stateLabel}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <p className="text-xs font-semibold text-gray-500">Due</p>
          <p className="mt-2 text-sm font-semibold">
            {detail.dueAt ? formatDueDate(detail.dueAt) : 'No due date'}
          </p>
        </article>
        <article className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <p className="text-xs font-semibold text-gray-500">Status</p>
          <p className="mt-2 text-sm font-semibold">{stateLabel}</p>
        </article>
        <article className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <p className="text-xs font-semibold text-gray-500">You can submit</p>
          {itemTypes.length > 0 ? (
            <ul className="mt-2 grid gap-1 text-sm text-gray-700">
              {itemTypes.map((itemType) => (
                <li key={itemType}>
                  {itemType === 'SINGLE_CHOICE'
                    ? 'Single choice'
                    : itemType === 'TEXT'
                      ? 'Written answer'
                      : 'File upload'}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-gray-700">No submission items</p>
          )}
        </article>
        <article className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <p className="text-xs font-semibold text-gray-500">Questions</p>
          <p className="mt-2 text-sm font-semibold">{totalCount}</p>
          {detail.submission ? (
            <p className="mt-1 text-xs text-gray-600">
              {answeredCount} of {totalCount} answered
            </p>
          ) : null}
        </article>
      </div>

      {detail.submission && totalCount > 0 ? (
        <div
          role="progressbar"
          aria-label="Assignment progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-2 overflow-hidden rounded-full bg-gray-200"
        >
          <span
            className="block h-full rounded-full bg-brand-teal"
            style={{ width: `${String(progress)}%` }}
          />
        </div>
      ) : null}

      <article className="rounded-3xl border border-gray-200 bg-gray-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Instructions</h2>
        <p className="mt-2 text-sm leading-6 text-gray-700">
          {detail.description ?? 'No additional instructions were provided.'}
        </p>
        {detail.rubric?.length ? (
          <div className="mt-5">
            <h3 className="text-sm font-semibold">Rubric</h3>
            <ul className="mt-2 grid gap-2">
              {detail.rubric.map((rubric) => (
                <li key={rubric.name} className="rounded-xl bg-gray-50 px-3 py-2 text-sm">
                  <span className="font-medium">{rubric.name}</span>
                  {rubric.description ? (
                    <span className="block text-xs text-gray-600">{rubric.description}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </article>

      {detail.isLate || detail.allowResubmission ? (
        <article className="rounded-3xl border border-gray-200 bg-gray-50 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Late work and resubmission</h2>
          {detail.isLate ? (
            <p className="mt-2 text-sm text-gray-700">
              <span className="font-semibold">Late work</span>
              <span className="block text-gray-600">
                This assignment is overdue. The submission status shown is based on real submission
                data.
              </span>
            </p>
          ) : null}
          {detail.allowResubmission ? (
            <p className="mt-3 text-sm text-gray-700">
              <span className="font-semibold">Resubmission</span>
              <span className="block text-gray-600">
                Resubmission is allowed while this assignment remains available.
              </span>
            </p>
          ) : null}
        </article>
      ) : null}

      {totalCount > 0 ? (
        <article className="rounded-3xl border border-gray-200 bg-gray-50 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Assignment questions</h2>
          <ol className="mt-4 grid gap-4">
            {detail.items.map((item) => (
              <li key={item.id} className="rounded-2xl border border-gray-200 p-4">
                <p className="text-sm font-semibold">
                  {item.position}. {item.prompt}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {item.type === 'SINGLE_CHOICE'
                    ? 'Single choice'
                    : item.type === 'FILE_UPLOAD'
                      ? 'File upload'
                      : 'Written answer'}
                </p>
                {item.type === 'SINGLE_CHOICE' ? (
                  <ul className="mt-3 grid gap-2">
                    {item.options.map((option) => (
                      <li
                        key={option.id}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-700"
                      >
                        {option.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        </article>
      ) : null}
    </section>
  );
}
