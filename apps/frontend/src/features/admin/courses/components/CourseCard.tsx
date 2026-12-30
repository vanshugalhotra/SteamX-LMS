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
      <CourseCover thumbnail={thumbnail} muted={isArchived} />

      <div className="flex min-w-0 items-start justify-between gap-3 px-5 pt-5">
        <h2 className="line-clamp-2 min-w-0 wrap-anywhere text-base leading-snug font-semibold">
          {course.title}
        </h2>
        <CourseStatusBadge status={course.status} />
      </div>
      <p
        className={cn(
          'mx-5 mt-2 line-clamp-2 wrap-anywhere text-sm',
          course.description ? 'text-neutral-600' : 'text-neutral-500',
        )}
      >
        {course.description ?? 'No description added'}
      </p>

      <CourseCounts
        courseId={course.id}
        tint={isArchived ? 'bg-neutral-100' : COURSE_THUMBNAILS[thumbnail].tint}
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

function CourseCounts({ courseId, tint }: { courseId: string; tint: string }) {
  const { data: outline, isPending } = useCourseOutline(courseId);
  const lessons = outline?.modules.reduce((total, module) => total + module.lessons.length, 0);

  return (
    <div className="mt-auto grid grid-cols-2 gap-3 px-5 pt-5 pb-5">
      <Count
        icon={Layers}
        tint={tint}
        value={outline?.modules.length}
        one="module"
        many="modules"
        isPending={isPending}
      />
      <Count
        icon={FileText}
        tint={tint}
        value={lessons}
        one="lesson"
        many="lessons"
        isPending={isPending}
      />
    </div>
  );
}

function Count({
  icon: Icon,
  tint,
  value,
  one,
  many,
  isPending,
}: {
  icon: LucideIcon;
  tint: string;
  /** Missing while the counts load, or when they could not be loaded. */
  value: number | undefined;
  one: string;
  many: string;
  isPending: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', tint)}>
        <Icon className="size-5 text-neutral-800" strokeWidth={1.75} aria-hidden="true" />
      </span>
      {isPending ? (
        <Skeleton className="h-4 w-16" />
      ) : (
        <p className="text-sm text-neutral-600">
          {value === undefined ? (
            `No ${many} count`
          ) : (
            <>
              <span className="font-semibold text-neutral-900 tabular-nums">{value}</span>{' '}
              {value === 1 ? one : many}
            </>
          )}
        </p>
      )}
    </div>
  );
}
