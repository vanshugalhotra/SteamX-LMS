/**
 * The modules and lessons of a course as one list, on the course page and next to a lesson. Everything
 * uses the course's own colour. One lesson stands out: the open one, or else the next one to do.
 */
import { useState } from 'react';
import { ArrowRight, Check, ChevronDown, Play } from 'lucide-react';
import { Link } from 'react-router';
import { CourseTint } from '@/components/course/CourseTint';
import {
  COURSE_THUMBNAILS,
  courseThumbnailKey,
  type CourseThumbnailStyle,
} from '@/components/course/course-thumbnails';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { getOutlineProgress } from '../../model/course-progress';
import type { StudentLearningLesson, StudentLearningOutline } from '../../model/types';

/** The module number inside a ring that fills up. A finished module has a tick in a full ring. */
function ModuleRing({
  number,
  done,
  total,
  colors,
}: {
  number: number;
  done: number;
  total: number;
  colors: CourseThumbnailStyle;
}) {
  const finished = done === total;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative grid size-11 shrink-0 place-items-center rounded-full text-neutral-900',
        finished ? colors.sky : 'bg-white',
      )}
    >
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90 fill-none">
        <circle cx="22" cy="22" r="20" strokeWidth="4" className="stroke-neutral-200" />
        {done > 0 && (
          <circle
            cx="22"
            cy="22"
            r="20"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${String((done / total) * 100)} 200`}
            className={colors.ring}
          />
        )}
      </svg>
      {finished ? (
        <Check className="relative size-5" strokeWidth={2.5} />
      ) : (
        <span className="relative font-heading text-sm font-semibold">{number}</span>
      )}
    </span>
  );
}

function LessonLink({
  lesson,
  previous,
  to,
  number,
  isLast,
  mark,
  colors,
}: {
  lesson: StudentLearningLesson;
  previous: StudentLearningLesson | undefined;
  to: string;
  number: number;
  isLast: boolean;
  mark: 'open' | 'next' | undefined;
  colors: CourseThumbnailStyle;
}) {
  const { title, completed } = lesson;
  // The line has the course's colour as far as the lessons are done.
  const lineClass = (done: boolean) =>
    cn('absolute left-1/2 w-0.5 -translate-x-1/2', done ? colors.bar : 'bg-neutral-200');
  return (
    <li className="px-2">
      <Link
        to={to}
        aria-current={mark === 'open' ? 'page' : undefined}
        className={cn(
          'group/lesson relative isolate flex min-h-12 min-w-0 items-center gap-3 rounded-lg py-2 pr-2 pl-1 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:pl-2',
          !mark && 'hover:bg-neutral-100',
        )}
      >
        {mark && <CourseTint className={cn('opacity-50', colors.sky)} />}
        {/* As wide as the ring of the module, so the line runs down from its middle. */}
        <span
          aria-hidden="true"
          className="relative grid w-11 shrink-0 place-items-center self-stretch"
        >
          {/* The first line starts at the ring, across the space below the module's title. */}
          <span
            className={cn(
              lineClass(previous ? previous.completed : completed),
              'bottom-1/2',
              previous ? '-top-2' : '-top-5.5',
            )}
          />
          {!isLast && <span className={cn(lineClass(completed), 'top-1/2 -bottom-2')} />}
          <span
            className={cn(
              'relative grid size-7 place-items-center rounded-full text-xs font-semibold',
              mark
                ? 'bg-secondary text-secondary-foreground'
                : completed
                  ? cn(colors.bar, 'text-neutral-900')
                  : 'border-2 border-neutral-300 bg-white text-neutral-600',
            )}
          >
            {mark ? (
              <Play className="size-3 translate-x-px fill-current" />
            ) : completed ? (
              <Check className="size-4" strokeWidth={2.5} />
            ) : (
              number
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          {mark === 'next' && (
            <span className="block text-xs text-neutral-700">Your next lesson</span>
          )}{' '}
          <span
            className={cn(
              'block wrap-break-word',
              mark
                ? 'font-semibold text-neutral-900'
                : completed
                  ? 'text-neutral-600'
                  : 'text-neutral-900',
            )}
          >
            {title}
          </span>
          <span className="sr-only">{completed ? 'Done' : 'Not done yet'}</span>
        </span>
        {mark === 'next' && (
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground"
          >
            <ArrowRight
              className="size-4 transition-transform motion-safe:group-hover/lesson:translate-x-0.5"
              strokeWidth={2}
            />
          </span>
        )}
      </Link>
    </li>
  );
}

export function StudentCourseTree({
  outline,
  currentLessonId,
}: {
  outline: StudentLearningOutline;
  /** The lesson on screen. Without it, the next lesson stands out. */
  currentLessonId?: string;
}) {
  const { course, deliveryId, modules } = outline;
  const colors = COURSE_THUMBNAILS[courseThumbnailKey(course)];
  const markedId = currentLessonId ?? getOutlineProgress(modules).next?.id;
  const markedModule = modules.find(({ lessons }) => lessons.some(({ id }) => id === markedId));
  const [openIds, setOpenIds] = useState(
    () => new Set([markedModule ?? modules.at(0)].map((module) => module?.id)),
  );
  // Moving into another module opens it; modules the student opened stay open.
  const [shownLessonId, setShownLessonId] = useState(currentLessonId);
  if (currentLessonId !== shownLessonId) {
    setShownLessonId(currentLessonId);
    if (markedModule) setOpenIds((current) => new Set(current).add(markedModule.id));
  }

  return (
    <div className="divide-y divide-border">
      {modules.map(({ id: moduleId, title, lessons }, index) => {
        const done = lessons.filter(({ completed }) => completed).length;
        return (
          <details
            key={moduleId}
            open={openIds.has(moduleId)}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open;
              setOpenIds((current) => {
                if (current.has(moduleId) === isOpen) return current;
                const next = new Set(current);
                if (isOpen) next.add(moduleId);
                else next.delete(moduleId);
                return next;
              });
            }}
            className="group/module"
          >
            <summary className="flex min-h-18 cursor-pointer list-none items-center gap-3 p-3 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:px-4 [&::-webkit-details-marker]:hidden">
              <ModuleRing number={index + 1} done={done} total={lessons.length} colors={colors} />
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word font-heading text-base leading-snug font-semibold text-heading">
                  {title}
                </span>
                <span className="mt-0.5 block text-xs text-neutral-600">
                  {done === lessons.length
                    ? `${plural(done, 'lesson')} done`
                    : `${String(done)} of ${plural(lessons.length, 'lesson')} done`}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-5 shrink-0 text-neutral-600 transition-transform group-open/module:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <ol className="pb-3">
              {lessons.map((lesson, position) => (
                <LessonLink
                  key={lesson.id}
                  lesson={lesson}
                  previous={position > 0 ? lessons[position - 1] : undefined}
                  to={PATHS.student.lesson(deliveryId, lesson.id)}
                  number={position + 1}
                  isLast={position === lessons.length - 1}
                  mark={lesson.id === markedId ? (currentLessonId ? 'open' : 'next') : undefined}
                  colors={colors}
                />
              ))}
            </ol>
          </details>
        );
      })}
    </div>
  );
}
