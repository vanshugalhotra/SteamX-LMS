import { FileText, Layers, Pencil, type LucideIcon } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { ButtonLink } from '@/components/ui/button-link';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { PageTips } from '@/components/ui/page-tips';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import type { CourseOutline } from '../model/types';
import { CoursePublishButton } from './CoursePublishButton';

const SUMMARY_ORDER = ['ACTIVE', 'DRAFT', 'ARCHIVED'] as const;

/** "12 published · 8 draft · 1 archived", leaving out statuses with none. */
function summarizeStatuses(items: { status: ContentStatus }[]): string {
  return SUMMARY_ORDER.map((status) => ({
    label: CONTENT_STATUS_PRESENTATION[status].label.toLowerCase(),
    count: items.filter((item) => item.status === status).length,
  }))
    .filter(({ count }) => count > 0)
    .map(({ label, count }) => `${String(count)} ${label}`)
    .join(' · ');
}

const TIPS = [
  'Publish in order: course, module, lesson. Teachers then release lessons to their students.',
  'Archiving a lesson doesn’t hide it from students who already have it. To hide it, ask teachers to unrelease it first.',
  'Making a lesson “Teachers only” hides it from students in every school at once. Changing it back shows it again.',
  'Published content can’t go back to Draft.',
];

/** The cover of the course's card, so the page is recognisable as the course that was clicked. */
export function CourseBanner({ outline }: { outline: CourseOutline }) {
  const { course, modules } = outline;
  const thumbnail = courseThumbnailKey(course);
  const isArchived = course.status === 'ARCHIVED';
  const lessons = modules.flatMap((module) => module.lessons);

  return (
    <header className="relative isolate overflow-hidden rounded-lg border border-border text-neutral-900">
      {/* Turned grey the same way as the cover, so the two always match. */}
      <div
        className={cn(
          'absolute inset-0 -z-20',
          COURSE_THUMBNAILS[thumbnail].sky,
          isArchived && 'grayscale',
        )}
        aria-hidden="true"
      />
      <div className="p-5 sm:p-6 xl:min-h-60 xl:max-w-3/5 xl:p-8 xl:pb-12">
        <span className="inline-flex rounded-sm bg-white">
          <CourseStatusBadge status={course.status} />
        </span>
        <div className="mt-3 flex items-start gap-1">
          <h1 className="wrap-anywhere text-xl font-semibold sm:text-2xl">{course.title}</h1>
          <PageTips tips={TIPS} />
        </div>
        <p className="mt-1 line-clamp-3 max-w-2xl wrap-anywhere text-sm text-neutral-800">
          {course.description?.length ? course.description : 'No description added'}
        </p>
        <div className="mt-4 space-y-1.5 text-sm">
          <Total icon={Layers} label={plural(modules.length, 'module')} items={modules} />
          <Total icon={FileText} label={plural(lessons.length, 'lesson')} items={lessons} />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <CoursePublishButton course={course} />
          <ButtonLink
            variant="secondary"
            className="rounded-full"
            to={PATHS.admin.courseEdit(course.id)}
          >
            <Pencil aria-hidden="true" />
            Edit course
          </ButtonLink>
        </div>
      </div>
      {/* Below the text until there is room for both side by side. */}
      <CourseCover
        thumbnail={thumbnail}
        muted={isArchived}
        scene="banner"
        className="h-32 xl:absolute xl:inset-x-0 xl:bottom-0 xl:-z-10 xl:h-52"
      />
    </header>
  );
}

function Total({
  icon: Icon,
  label,
  items,
}: {
  icon: LucideIcon;
  label: string;
  items: { status: ContentStatus }[];
}) {
  return (
    <p className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>
        <span className="font-semibold">{label}</span>
        {items.length > 0 && (
          <span className="text-neutral-700"> · {summarizeStatuses(items)}</span>
        )}
      </span>
    </p>
  );
}
