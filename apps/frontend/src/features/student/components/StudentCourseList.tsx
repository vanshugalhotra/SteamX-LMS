import { BookOpen, RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { StudentLearningCourse } from '../model/types';
import { StudentCourseCard } from './StudentCourseCard';

interface StudentCourseListProps {
  courses?: StudentLearningCourse[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  loadingLabel: string;
}

export function StudentCourseList({
  courses,
  isPending,
  isError,
  onRetry,
  loadingLabel,
}: StudentCourseListProps) {
  if (isPending) {
    return (
      <div
        role="status"
        aria-label={loadingLabel}
        aria-busy="true"
        className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
      >
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            aria-hidden="true"
            className="min-h-80 animate-pulse rounded-3xl bg-gray-100"
          />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-3">
        <Alert>We couldn&apos;t load your courses. Please try again.</Alert>
        <Button type="button" variant="secondary" onClick={onRetry}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!courses?.length) {
    return (
      <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-200 px-6 py-12 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-yellow-100 text-gray-900">
          <BookOpen className="size-7" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold">No courses available</h3>
        <p className="max-w-md text-sm text-gray-600">
          You are not currently enrolled in any available course. If you expected one, ask your
          teacher.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <StudentCourseCard key={course.deliveryId} course={course} />
      ))}
    </div>
  );
}
