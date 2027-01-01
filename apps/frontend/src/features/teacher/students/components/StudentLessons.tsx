/** One student's released lessons by module. Each module shows one bar segment per lesson. */
import { BookOpen, Check, ChevronDown } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import type { StudentLessonProgress } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cn } from '@/lib/utils';

interface LessonModule {
  title: string;
  lessons: StudentLessonProgress[];
}

/** Lessons arrive in module order, so a new title starts a new module. */
function groupByModule(lessons: StudentLessonProgress[]) {
  const modules: LessonModule[] = [];
  for (const lesson of lessons) {
    const current = modules.at(-1);
    if (current?.title === lesson.moduleTitle) current.lessons.push(lesson);
    else modules.push({ title: lesson.moduleTitle, lessons: [lesson] });
  }
  return modules;
}

function ModuleProgress({
  module: { title, lessons },
  barClass,
  defaultOpen,
}: {
  module: LessonModule;
  barClass: string;
  defaultOpen: boolean;
}) {
  const completed = lessons.filter((lesson) => lesson.completed).length;

  return (
    <details open={defaultOpen} className="group">
      <summary className="cursor-pointer list-none px-4 py-3 transition-colors hover:bg-neutral-50 focus-visible:-outline-offset-2 motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-start gap-3">
          <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere text-neutral-900">
            {title}
          </span>
          <span className="text-sm whitespace-nowrap text-neutral-600">
            {completed} of {lessons.length}
          </span>
          <ChevronDown
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 size-4 shrink-0 text-neutral-600 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </span>
        <span aria-hidden="true" className="mt-2 flex gap-1">
          {lessons.map((lesson, index) => (
            <span
              key={index}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                lesson.completed ? barClass : 'bg-neutral-200',
              )}
            />
          ))}
        </span>
      </summary>
      <ul className="space-y-3 px-4 pt-1 pb-4">
        {lessons.map((lesson, index) => (
          <li key={index} className="flex items-start gap-3 text-sm">
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full',
                lesson.completed ? 'bg-success text-white' : 'border border-neutral-400',
              )}
            >
              {lesson.completed && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              <span className="block wrap-anywhere text-neutral-900">{lesson.lessonTitle}</span>
              <span className="block text-xs text-neutral-600">
                {lesson.completedAt
                  ? `Completed ${formatDate(lesson.completedAt)}`
                  : 'Not completed'}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function StudentLessons({
  lessons,
  barClass,
}: {
  lessons: StudentLessonProgress[];
  /** Colour of completed lessons, as a background class. */
  barClass: string;
}) {
  const modules = groupByModule(lessons);
  // Opens where the student is now; the other modules stay short.
  const current = modules.findIndex((module) => module.lessons.some(({ completed }) => !completed));

  return (
    <section aria-labelledby="student-lessons-title" className="min-w-0 space-y-3">
      <h2 id="student-lessons-title" className="text-lg font-semibold">
        Lessons
      </h2>
      {modules.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No lessons released yet"
          description="Release a lesson to see the student's progress here."
        />
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-white">
          {modules.map((module, index) => (
            <ModuleProgress
              key={index}
              module={module}
              barClass={barClass}
              defaultOpen={index === current}
            />
          ))}
        </div>
      )}
    </section>
  );
}
