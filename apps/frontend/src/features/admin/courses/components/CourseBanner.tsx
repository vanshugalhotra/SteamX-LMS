import { Eye, FileText, Layers, Pencil, type LucideIcon } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { PageTips } from '@/components/ui/page-tips';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import type { CourseOutline } from '../model/types';
import { CourseBannerFrame } from './CourseBannerFrame';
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
  'Archiving a lesson doesn’t hide it from students who already have it. To hide it, ask teachers to unrelease it first.',
  'Published content can’t go back to Draft.',
];

export function CourseBanner({ outline }: { outline: CourseOutline }) {
  const { course, modules } = outline;
  const lessons = modules.flatMap((module) => module.lessons);

  return (
    <CourseBannerFrame course={course} tips={<PageTips tips={TIPS} />}>
      <div className="mt-4 space-y-1.5 text-sm">
        <Total icon={Layers} label={plural(modules.length, 'module')} items={modules} />
        <Total icon={FileText} label={plural(lessons.length, 'lesson')} items={lessons} />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <CoursePublishButton course={course} />
        <ButtonLink
          variant="secondary"
          className="rounded-full"
          to={PATHS.admin.coursePublished(course.id)}
        >
          <Eye aria-hidden="true" />
          {course.status === 'ACTIVE' ? 'View published course' : 'View full course'}
        </ButtonLink>
        <ButtonLink
          variant="secondary"
          className="rounded-full"
          to={PATHS.admin.courseEdit(course.id)}
        >
          <Pencil aria-hidden="true" />
          Edit course
        </ButtonLink>
      </div>
    </CourseBannerFrame>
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
