import { LockKeyhole } from 'lucide-react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PATHS } from '@/lib/paths';

export function StudentLessonBreadcrumb({
  deliveryId,
  courseTitle,
  current,
}: {
  deliveryId: string;
  courseTitle: string;
  current: string;
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-2 text-xs text-gray-600"
    >
      <Link
        to={PATHS.student.courses}
        className="rounded outline-none hover:text-foreground hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        Courses
      </Link>
      <span aria-hidden="true">/</span>
      <Link
        to={PATHS.student.course(deliveryId)}
        className="rounded outline-none hover:text-foreground hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        {courseTitle}
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page" className="font-medium text-gray-900">
        {current}
      </span>
    </nav>
  );
}

export function StudentLessonState({
  title,
  message,
  onRetry,
  retryable = true,
  accessDenied = false,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retryable?: boolean;
  accessDenied?: boolean;
}) {
  return (
    <section className="space-y-4" aria-labelledby="student-lesson-state-title">
      <h1
        id="student-lesson-state-title"
        tabIndex={-1}
        className="text-xl font-semibold text-brand-navy"
      >
        {title}
      </h1>
      <Alert>
        {accessDenied && (
          <LockKeyhole className="mr-2 inline size-4 align-text-bottom" aria-hidden="true" />
        )}
        {message}
      </Alert>
      {retryable && onRetry && (
        <Button type="button" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
      {!retryable && (
        <Link
          to={PATHS.student.courses}
          className="inline-flex rounded-xl px-3 py-2 text-sm font-medium text-brand-navy outline-none hover:bg-brand-side focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          Back to courses
        </Link>
      )}
    </section>
  );
}
