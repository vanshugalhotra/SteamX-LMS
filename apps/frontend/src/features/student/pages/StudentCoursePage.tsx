import { BookOpen, LockKeyhole } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useStudentDeliveryOutline, useStudentDeliveryProgress } from '../queries';
import { StudentLearningOutline } from '../components/StudentLearningOutline';

function isApiStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

function StudentCourseBreadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
      <Link
        to={PATHS.student.courses}
        className="rounded outline-none hover:text-foreground hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Courses
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page" className="font-medium text-gray-900">
        {current}
      </span>
    </nav>
  );
}

function StudentCoursePageError({
  title,
  message,
  onRetry,
  retryable = true,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retryable?: boolean;
}) {
  return (
    <div className="space-y-4">
      <StudentCourseBreadcrumb current={title} />
      <h1 tabIndex={-1} className="text-[22px] font-semibold">
        {title}
      </h1>
      <Alert>{message}</Alert>
      {retryable && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function StudentCoursePage() {
  const { deliveryId = '' } = useParams();
  const outlineQuery = useStudentDeliveryOutline(deliveryId);
  const progressQuery = useStudentDeliveryProgress(deliveryId);
  const retry = () => {
    void Promise.all([outlineQuery.refetch(), progressQuery.refetch()]);
  };
  const outlineNotFound = isApiStatus(outlineQuery.error, 404);
  const progressNotFound = isApiStatus(progressQuery.error, 404);
  const accessExpired =
    isApiStatus(outlineQuery.error, 403) || isApiStatus(progressQuery.error, 403);
  const emptyOutline =
    progressQuery.isSuccess &&
    progressQuery.data.totalLessons === 0 &&
    (outlineNotFound || (outlineQuery.isSuccess && outlineQuery.data.modules.length === 0));
  const deliveryUnavailable =
    !emptyOutline &&
    ((outlineNotFound && progressNotFound) ||
      (outlineNotFound && progressQuery.isSuccess && progressQuery.data.totalLessons > 0) ||
      (outlineQuery.isSuccess && progressNotFound));
  const inconsistentData =
    outlineQuery.isSuccess &&
    progressQuery.isSuccess &&
    outlineQuery.data.modules.length === 0 &&
    progressQuery.data.totalLessons > 0;
  const queryError =
    [outlineQuery.error, progressQuery.error].find((error) => !isApiStatus(error, 404)) ??
    outlineQuery.error ??
    progressQuery.error;
  const loading = outlineQuery.isPending || progressQuery.isPending;

  if (!deliveryId) {
    return (
      <StudentCoursePageError
        title="Course unavailable"
        message="This course is not available to your account."
        onRetry={retry}
        retryable={false}
      />
    );
  }

  if (loading) {
    return (
      <section aria-labelledby="student-course-loading" className="space-y-4">
        <StudentCourseBreadcrumb current="Course outline" />
        <div
          id="student-course-loading"
          role="status"
          aria-label="Loading course outline"
          className="h-52 animate-pulse rounded-3xl bg-gray-100"
        />
      </section>
    );
  }

  if (accessExpired) {
    return (
      <section className="space-y-4" aria-labelledby="student-course-title">
        <StudentCourseBreadcrumb current="Course access unavailable" />
        <header>
          <h1 id="student-course-title" tabIndex={-1} className="text-[22px] font-semibold">
            Course access unavailable
          </h1>
        </header>
        <Alert>
          <span className="inline-flex items-center gap-2">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            This course subscription is inactive or expired. Ask your school to renew access.
          </span>
        </Alert>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </section>
    );
  }

  if (emptyOutline) {
    return (
      <section className="space-y-4" aria-labelledby="student-course-title">
        <StudentCourseBreadcrumb current="Course outline" />
        <header>
          <h1 id="student-course-title" tabIndex={-1} className="text-[22px] font-semibold">
            Course outline
          </h1>
          <p className="mt-1 text-sm text-gray-600">Your learning progress will appear here.</p>
        </header>
        <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-teal-100 text-brand-navy">
            <BookOpen className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold">No lessons released yet</h2>
          <p className="max-w-md text-sm text-gray-600">
            There are no lessons available in this course right now. Check back when your teacher
            releases the course content.
          </p>
        </div>
      </section>
    );
  }

  if (deliveryUnavailable) {
    return (
      <StudentCoursePageError
        title="Course unavailable"
        message="This course is not available to your account."
        onRetry={retry}
        retryable={false}
      />
    );
  }

  if (inconsistentData || queryError || !outlineQuery.data || !progressQuery.data) {
    return (
      <section className="space-y-4">
        <StudentCoursePageError
          title="Course outline unavailable"
          message={
            inconsistentData
              ? 'Your course outline and progress could not be matched. Try again to reload them.'
              : queryError
                ? `We couldn't load this course right now. ${getErrorMessage(queryError)}`
                : 'We could not load your course outline.'
          }
          onRetry={retry}
        />
      </section>
    );
  }

  const { course, modules } = outlineQuery.data;
  const { totalLessons, completedLessons } = progressQuery.data;

  return (
    <section className="space-y-4" aria-labelledby="student-course-title">
      <StudentCourseBreadcrumb current={course.title} />
      <header>
        <h1
          id="student-course-title"
          tabIndex={-1}
          className="text-[22px] font-semibold sm:text-2xl"
        >
          Course outline
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Browse released lessons and track your progress.
        </p>
      </header>
      <StudentLearningOutline
        courseTitle={course.title}
        completedLessons={completedLessons}
        totalLessons={totalLessons}
        modules={modules}
        deliveryId={deliveryId}
      />
    </section>
  );
}
