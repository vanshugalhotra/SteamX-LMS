import { ArrowRight, FileText, Layers, type LucideIcon } from 'lucide-react';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import type { CourseListItem } from '../model/types';
import { CourseCardContent } from './CourseCardContent';

/** Content of a course card. The list makes the whole card a link to the curriculum. */
export function CourseCard({ course }: { course: CourseListItem }) {
  const thumbnail = courseThumbnailKey(course);

  return (
    <div className="flex h-full flex-col">
      <CourseCardContent
        title={course.title}
        description={course.description}
        thumbnail={thumbnail}
        status={course.status}
      />

      <CourseContents course={course} barClass={COURSE_THUMBNAILS[thumbnail].bar} />

      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <span className="text-xs whitespace-nowrap text-neutral-500">
          Updated{' '}
          <span className="font-medium text-neutral-700">
            {formatDate(course.updatedAt, 'en-GB')}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          Curriculum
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
function CourseContents({ course, barClass }: { course: CourseListItem; barClass: string }) {
  const { moduleCount, lessonCount, publishedLessonCount: published } = course;
  // Archived lessons are retired, so they do not count as work left to publish.
  const current = lessonCount - course.archivedLessonCount;

  return (
    <div className="px-5 pb-5">
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Count icon={Layers} value={moduleCount} one="module" many="modules" />
        <Count icon={FileText} value={lessonCount} one="lesson" many="lessons" />
      </div>
      {/* An archived course is retired, so there is nothing left to publish. */}
      {course.status !== 'ARCHIVED' && (
        <div className="mt-3">
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
            <div
              className={cn('h-full rounded-full', barClass)}
              style={{ width: `${String(current && (published / current) * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-neutral-600">
            {current === 0
              ? 'No lessons to publish yet'
              : published === current
                ? 'All lessons published'
                : `${String(published)} of ${String(current)} lessons published`}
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
