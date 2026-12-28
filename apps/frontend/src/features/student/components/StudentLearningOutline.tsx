import { useState } from 'react';
import { Check, ChevronDown, Circle } from 'lucide-react';
import { Link } from 'react-router';
import { PATHS } from '@/lib/paths';
import { getOutlineProgress, getProgressPercentage } from '../model/course-progress';
import type { StudentLearningModule } from '../model/types';
import { sectionTitleClass } from './student-styles';

export function StudentLearningOutline({
  heading,
  courseTitle,
  modules,
  deliveryId,
  currentLessonId,
}: {
  /** Shows the title and progress panel. Leave out for the plain list of modules. */
  heading?: string;
  courseTitle: string;
  modules: StudentLearningModule[];
  deliveryId: string;
  currentLessonId?: string;
}) {
  const { lessons, completed } = getOutlineProgress(modules);
  const allDone = completed === lessons.length;
  const progress = getProgressPercentage(completed, lessons.length);
  const currentModule = modules.find((module) =>
    module.lessons.some((lesson) => lesson.id === currentLessonId),
  );
  const [openModules, setOpenModules] = useState(() => {
    const firstIncomplete = modules.find((module) =>
      module.lessons.some((lesson) => !lesson.completed),
    );
    return new Set([(currentModule ?? firstIncomplete ?? modules[0]).id]);
  });
  // Moving into another module opens it; modules the student opened stay open.
  const [shownLessonId, setShownLessonId] = useState(currentLessonId);
  if (currentLessonId !== shownLessonId) {
    setShownLessonId(currentLessonId);
    if (currentModule) setOpenModules((current) => new Set(current).add(currentModule.id));
  }

  return (
    <aside
      aria-label={`${courseTitle} course outline`}
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      {heading && (
        <header className="bg-brand-teal p-4 text-brand-navy">
          <h2 className={sectionTitleClass}>{heading}</h2>
          <div
            role="progressbar"
            aria-label={`${courseTitle} progress`}
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 h-2 overflow-hidden rounded-full bg-white/60"
          >
            <span
              className="block h-full rounded-full bg-brand-coral transition-[width]"
              style={{ width: `${String(progress)}%` }}
            />
          </div>
          <p className="mt-2 text-xs font-medium">
            {allDone
              ? 'All released lessons done. Your teacher may release more.'
              : `${String(completed)} of ${String(lessons.length)} released lessons done`}
          </p>
        </header>
      )}
      <div className="p-2">
        {modules.map((module, index) => {
          const moduleCompleted = module.lessons.filter((lesson) => lesson.completed).length;
          const complete = moduleCompleted === module.lessons.length;

          return (
            <details
              key={module.id}
              open={openModules.has(module.id)}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setOpenModules((current) => {
                  if (current.has(module.id) === isOpen) return current;
                  const next = new Set(current);
                  if (isOpen) next.add(module.id);
                  else next.delete(module.id);
                  return next;
                });
              }}
              className="group border-b border-gray-100 last:border-0"
            >
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-3 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold ${
                    complete ? 'bg-brand-teal text-brand-navy' : 'bg-brand-coral text-brand-navy'
                  }`}
                >
                  {complete ? <Check className="size-4" aria-hidden="true" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block wrap-break-word text-sm font-semibold">
                    {module.title}
                  </span>
                  <span className="text-xs text-gray-600">
                    {moduleCompleted} of {module.lessons.length} lessons
                  </span>
                </span>
                <ChevronDown
                  className="size-4 shrink-0 text-gray-500 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <ul className="mb-2 ml-5 grid gap-0.5 border-l-2 border-gray-200 pl-3">
                {module.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <Link
                      to={PATHS.student.lesson(deliveryId, lesson.id)}
                      aria-current={lesson.id === currentLessonId ? 'page' : undefined}
                      className={`flex min-w-0 items-center min-h-11 gap-2 rounded-lg px-2 py-2 text-sm outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/40 ${
                        lesson.id === currentLessonId
                          ? 'bg-brand-side font-semibold text-brand-navy'
                          : ''
                      }`}
                    >
                      {lesson.completed ? (
                        <span className="grid size-4.5 shrink-0 place-items-center rounded-full bg-brand-teal text-brand-navy">
                          <Check className="size-3" aria-hidden="true" />
                        </span>
                      ) : (
                        <Circle className="size-4.5 shrink-0 text-gray-400" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1 wrap-break-word">{lesson.title}</span>
                      <span className="shrink-0 text-xs text-gray-500">
                        {lesson.completed ? 'Complete' : 'Incomplete'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </aside>
  );
}
