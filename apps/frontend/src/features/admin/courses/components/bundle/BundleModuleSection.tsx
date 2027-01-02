import { ChevronRight, FileText, Presentation } from 'lucide-react';
import { Link } from 'react-router';
import { CourseTint } from '@/components/course/CourseTint';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { BundleLesson, BundleModule } from '../../model/course-bundle';
import { BundleAssignmentList } from './BundleAssignmentList';

export function BundleModuleSection({
  id,
  module,
  number,
  info,
  colorClass,
}: {
  /** The contents list jumps to it. */
  id: string;
  module: BundleModule;
  number: number;
  /** What is inside, e.g. "4 lessons · 2 assignments". */
  info: string;
  /** Background in the colour of the course. */
  colorClass: string;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      // The margin keeps it below the sticky page header after a jump.
      className="scroll-mt-23 overflow-hidden rounded-lg border border-border bg-white outline-none"
    >
      <div className="relative isolate flex items-center gap-3 px-4 py-3">
        <CourseTint className={colorClass} />
        <span
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold text-neutral-900 tabular-nums',
            colorClass,
          )}
        >
          {number}
        </span>
        <div className="min-w-0">
          <h3 id={`${id}-title`} className="font-sans text-base font-semibold wrap-anywhere">
            {module.title}
          </h3>
          <p
            className={cn(
              'text-xs',
              module.lessons.length === 0 ? 'text-warning-ink' : 'text-neutral-700',
            )}
          >
            Module {number} · {info}
          </p>
        </div>
      </div>
      {module.lessons.length > 0 && (
        <ol className="divide-y divide-border border-t border-border">
          {module.lessons.map((lesson, index) => (
            <LessonItem key={lesson.id} lesson={lesson} number={index + 1} />
          ))}
        </ol>
      )}
      {module.assignments.length > 0 && (
        <div className="border-t border-border">
          <div className="border-b border-border bg-neutral-50 px-4 py-2">
            <h4 className="font-sans text-sm font-semibold">Module assignments</h4>
            <p className="text-xs text-neutral-600">For the whole module, not one lesson</p>
          </div>
          <BundleAssignmentList
            label={`Assignments for ${module.title}`}
            assignments={module.assignments}
          />
        </div>
      )}
    </section>
  );
}

function LessonItem({ lesson, number }: { lesson: BundleLesson; number: number }) {
  return (
    <li>
      <div className="group relative isolate flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-neutral-50 motion-reduce:transition-none">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-600"
        >
          <FileText className="size-5" strokeWidth={1.75} />
        </span>
        {/* On phones the badge moves below the title, so the title keeps the full width. */}
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <Link
              to={PATHS.admin.lessonPreview(lesson.id)}
              className={cn(
                stretchedLinkClass,
                'text-sm font-medium wrap-anywhere text-neutral-900 focus-visible:after:-outline-offset-2',
              )}
            >
              {lesson.title}
            </Link>
            <p className="text-xs text-neutral-600">
              Lesson {number}
              {lesson.blockCount === 0 && (
                <span className="text-warning-ink"> · This lesson has no content</span>
              )}
            </p>
          </div>
          {lesson.audience === 'TEACHER_ONLY' && (
            <Badge className="max-sm:mt-1">
              <Presentation className="size-3" aria-hidden="true" />
              Teachers only
            </Badge>
          )}
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-neutral-400 transition-colors group-hover:text-neutral-700 motion-reduce:transition-none"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>
      <BundleAssignmentList
        branch
        label={`Assignments for ${lesson.title}`}
        assignments={lesson.assignments}
      />
    </li>
  );
}
