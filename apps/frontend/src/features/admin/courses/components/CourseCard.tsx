import { ArrowRight, FileText, Layers, type LucideIcon } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import type { Course } from '../model/types';
import { useCourseOutline } from '../queries';

/** Content of a course card. The list makes the whole card a link to the curriculum. */
export function CourseCard({ course }: { course: Course }) {
  const thumbnail = courseThumbnailKey(course);
  const isArchived = course.status === 'ARCHIVED';

  return (
    <div className="flex h-full flex-col">
      <div className="relative overflow-hidden">
        <CourseCover
          thumbnail={thumbnail}
          muted={isArchived}
          className="h-36 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
        />
        <span className="absolute top-3 left-3 flex rounded-sm bg-white">
          <CourseStatusBadge status={course.status} />
        </span>
      </div>

      <div className="flex-1 px-5 pt-4 pb-5">
        <h2 className="line-clamp-2 wrap-anywhere text-lg leading-snug font-semibold">
          {course.title}
        </h2>
        <p
          className={cn(
            'mt-1 line-clamp-2 wrap-anywhere text-sm',
            course.description ? 'text-neutral-600' : 'text-neutral-500',
          )}
        >
          {course.description ?? 'No description added'}
        </p>
      </div>

      <CourseContents
        courseId={course.id}
        barClass={isArchived ? undefined : COURSE_THUMBNAILS[thumbnail].bar}
      />

      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <span className="text-xs text-neutral-500">
          Updated{' '}
          <span className="font-medium text-neutral-700">
            {formatDate(course.updatedAt, 'en-GB')}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          View curriculum
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
      </div>
    </div>
  );
}

/** What is inside the course, and how much of it is published. */
function CourseContents({
  courseId,
  barClass,
}: {
  courseId: string;
  /** Left out for an archived course: its lessons are archived too, so there is no progress. */
  barClass: string | undefined;
}) {
  const { data: outline, isPending } = useCourseOutline(courseId);

  if (isPending) {
    return (
      <div className="space-y-3 px-5 pb-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-full" />
      </div>
    );
  }
  if (!outline) {
    return <p className="px-5 pb-5 text-sm text-neutral-500">Lesson counts unavailable</p>;
  }

  const lessons = outline.modules.flatMap((module) => module.lessons);
  const current = lessons.filter((lesson) => lesson.status !== 'ARCHIVED');
  const published = current.filter((lesson) => lesson.status === 'ACTIVE').length;

  return (
    <div className="px-5 pb-5">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Count icon={Layers} value={outline.modules.length} one="module" many="modules" />
        <Count icon={FileText} value={lessons.length} one="lesson" many="lessons" />
      </div>
      {barClass && (
        <div className="mt-3">
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
            <div
              className={cn('h-full rounded-full', barClass)}
              style={{ width: `${String(current.length && (published / current.length) * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-neutral-600">
            {current.length === 0
              ? 'No lessons to publish yet'
              : published === current.length
                ? 'All lessons published'
                : `${String(published)} of ${String(current.length)} lessons published`}
          </p>
        </div>
      )}
    </div>
  );
}

function Count({
  icon: Icon,
  value,
  one,
  many,
}: {
  icon: LucideIcon;
  value: number;
  one: string;
  many: string;
}) {
  return (
    <p className="flex items-center gap-1.5 text-sm text-neutral-600">
      <Icon className="size-4 text-neutral-500" strokeWidth={1.75} aria-hidden="true" />
      <span>
        <span className="font-semibold text-neutral-900 tabular-nums">{value}</span>{' '}
        {value === 1 ? one : many}
      </span>
    </p>
  );
}
