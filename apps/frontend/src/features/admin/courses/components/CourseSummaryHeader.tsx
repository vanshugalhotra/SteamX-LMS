import { PageTips } from '@/components/ui/page-tips';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import type { CourseOutline } from '../model/types';
import { CourseStatusNotice } from './CourseStatusNotice';
import { CourseHero } from './CourseHero';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { CourseStatusSection } from './CourseStatusSection';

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

export function CourseSummaryHeader({
  outline,
  onAddModule,
}: {
  outline: CourseOutline;
  onAddModule: () => void;
}) {
  const totals = [
    { label: 'Modules', items: outline.modules },
    { label: 'Lessons', items: outline.modules.flatMap((module) => module.lessons) },
  ];

  return (
    <>
      <CourseHero>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1">
                <h1 className="text-2xl font-semibold">{outline.course.title}</h1>
                <PageTips tips={TIPS} />
              </div>
              <CourseStatusBadge status={outline.course.status} />
            </div>
            <p className="mt-1 max-w-2xl text-xs">
              {outline.course.description?.length
                ? outline.course.description
                : 'No description yet.'}
            </p>
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
              {totals.map(({ label, items }) => (
                <div key={label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-[11px] font-medium">
                    {label}
                    <span className="block font-normal">{summarizeStatuses(items)}</span>
                  </dt>
                  <dd className="text-2xl font-semibold">{items.length}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="relative flex flex-wrap items-center gap-2">
            <ButtonLink
              to={PATHS.admin.courseEdit(outline.course.id)}
              variant="secondary"
              className="rounded-full border border-brand-navy/40 bg-transparent text-brand-navy hover:border-brand-navy hover:bg-white/20 hover:text-brand-navy"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit course
            </ButtonLink>
            <CourseStatusSection course={outline.course} compact />
            {outline.course.status !== 'ARCHIVED' && (
              <Button
                type="button"
                onClick={onAddModule}
                className="rounded-full bg-brand-navy text-white"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add module
              </Button>
            )}
          </div>
        </div>
      </CourseHero>
      <CourseStatusNotice status={outline.course.status} />
    </>
  );
}
