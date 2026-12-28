/**
 * One course as a card. The progress ring is the thumbnail. The header colour says where the student
 * is: yellow is not started, coral is in progress, teal is all done, grey is nothing to open. Apart
 * from that, blue is what to click and red is late work.
 */
import {
  ArrowRight,
  BookOpen,
  CircleCheck,
  ClipboardList,
  Hourglass,
  Lock,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button-variants';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { getProgressPercentage } from '../model/course-progress';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import type { StudentLearningCourse } from '../model/types';

interface CourseLook {
  label: string;
  header: string;
  ring: string;
  /** Shown instead of the ring when there is nothing to open. */
  icon?: LucideIcon;
}

const LOOKS = {
  notStarted: { label: 'Not started', header: 'bg-yellow-500', ring: 'stroke-yellow-500' },
  inProgress: { label: 'In progress', header: 'bg-coral-500', ring: 'stroke-coral-500' },
  upToDate: { label: 'Up to date', header: 'bg-teal-500', ring: 'stroke-teal-500' },
  noLessons: {
    label: 'No lessons yet',
    header: 'bg-neutral-300',
    ring: 'stroke-neutral-400',
    icon: Hourglass,
  },
  ended: {
    label: 'Access ended',
    header: 'bg-neutral-300',
    ring: 'stroke-neutral-400',
    icon: Lock,
  },
} satisfies Record<string, CourseLook>;

function getLook({ state, completedLessons }: StudentDashboardCourse): CourseLook {
  if (state === 'ACCESS_ENDED') return LOOKS.ended;
  if (state === 'NOTHING_RELEASED') return LOOKS.noLessons;
  if (state === 'UP_TO_DATE') return LOOKS.upToDate;
  return completedLessons === 0 ? LOOKS.notStarted : LOOKS.inProgress;
}

const isPastDue = (dueAt: string | null) => dueAt !== null && new Date(dueAt) < new Date();

/** `nextDueAt` is the earliest date only, so late work must not read as if all of it is late. */
function describeWork({ assignmentsToDo, nextDueAt }: StudentDashboardCourse) {
  const due = describeDueDate(nextDueAt);
  const detail =
    assignmentsToDo > 1 && isPastDue(nextDueAt) ? `oldest was ${due.replace('Due', 'due')}` : due;
  return `${plural(assignmentsToDo, 'assignment')} to do · ${detail}`;
}

/** The thumbnail: same size and place on every card. */
function CourseThumbnail({
  title,
  percent,
  look,
}: {
  title: string;
  percent: number;
  look: CourseLook;
}) {
  const Icon = look.icon;
  if (Icon) {
    return (
      <span className="grid size-22 shrink-0 sm:size-24 place-items-center rounded-full bg-white text-neutral-700">
        <Icon className="size-8 sm:size-10" strokeWidth={1.75} aria-hidden="true" />
      </span>
    );
  }
  return (
    <div
      role="progressbar"
      aria-label={`${title} progress`}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative grid size-22 shrink-0 sm:size-24 place-items-center rounded-full bg-white"
    >
      <svg viewBox="0 0 88 88" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="44" cy="44" r="35" fill="none" strokeWidth="8" className="stroke-neutral-200" />
        {percent > 0 && (
          <circle
            cx="44"
            cy="44"
            r="35"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${String(percent)} 200`}
            className={look.ring}
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="relative font-heading text-base font-semibold text-neutral-900 sm:text-lg"
      >
        {percent}%
      </span>
    </div>
  );
}

/** Same height and place on every card, so a row of cards lines up. */
function CourseFooter({
  course,
  completed,
  isNext,
}: {
  course: StudentDashboardCourse;
  completed: number;
  isNext: boolean;
}) {
  const { courseTitle, deliveryId, nextLesson, state } = course;
  const action = completed === 0 ? 'Start' : 'Continue';

  return (
    <div className="flex min-h-20 min-w-0 items-center justify-between gap-3 border-t border-border pt-4 text-sm text-neutral-600">
      {state === 'ACCESS_ENDED' ? (
        <p className="flex items-center gap-2">
          <Lock className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          Ask your teacher.
        </p>
      ) : nextLesson ? (
        <>
          <p className="min-w-0">
            <span className="block text-xs">Next lesson</span>
            <span className="line-clamp-2 wrap-break-word font-medium text-neutral-900">
              {nextLesson.title}
            </span>
          </p>
          <Link
            to={PATHS.student.lesson(deliveryId, nextLesson.lessonId)}
            aria-label={`${action} ${courseTitle}: ${nextLesson.title}`}
            className={cn(
              buttonVariants({ variant: isNext ? 'default' : 'secondary' }),
              'relative z-10',
            )}
          >
            {action}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          {state === 'UP_TO_DATE' ? (
            <p className="flex min-w-0 items-center gap-2">
              <CircleCheck
                className="size-4 shrink-0 text-teal-700"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              All lessons done
            </p>
          ) : (
            <p className="min-w-0">Your teacher hasn&apos;t released any lessons yet.</p>
          )}
          {/* The title link covers the card, so this is only a visual cue. */}
          <span
            aria-hidden="true"
            className="inline-flex shrink-0 items-center gap-1 font-medium text-primary"
          >
            Open
            <ArrowRight className="size-4" />
          </span>
        </>
      )}
    </div>
  );
}

/** `details` adds the description, year and ended-course progress. The card also works without it. */
export function StudentCourseCard({
  course,
  details,
  heading: Heading,
  isNext = false,
}: {
  course: StudentDashboardCourse;
  details: StudentLearningCourse | undefined;
  heading: 'h2' | 'h3' | 'h4';
  /** The one course to carry on with. Only this card gets the primary button. */
  isNext?: boolean;
}) {
  const { courseTitle, deliveryId } = course;
  const ended = course.state === 'ACCESS_ENDED';
  // The dashboard sends no progress for ended courses; the course list still has it.
  const completed = ended ? (details?.completedLessons ?? 0) : course.completedLessons;
  const total = ended ? (details?.totalLessons ?? 0) : course.releasedLessons;
  const percent = ended ? getProgressPercentage(completed, total) : course.progressPercent;
  const look = getLook(course);

  return (
    <article
      className={cn(
        'group relative isolate flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-white',
        !ended && 'transition hover:border-primary hover:shadow-sm motion-reduce:transition-none',
      )}
    >
      <div
        className={cn(
          'flex h-40 shrink-0 min-w-0 items-center gap-4 p-4 text-neutral-900 sm:h-44 sm:p-5',
          look.header,
        )}
      >
        <span
          aria-hidden="true"
          className="absolute -top-10 -right-8 size-28 rounded-full bg-white/20"
        />
        <CourseThumbnail title={courseTitle} percent={percent} look={look} />
        {/* Not `relative`: the title link must cover the whole card. */}
        <div className="z-1 min-w-0 flex-1">
          <div className="flex flex-wrap gap-1">
            <Badge className="bg-white text-neutral-900">{look.label}</Badge>
            {isNext && <Badge className="bg-primary-tint text-primary-dark">Up next</Badge>}
          </div>
          <Heading
            title={courseTitle}
            className="mt-2 line-clamp-3 wrap-break-word text-base leading-snug font-semibold text-heading sm:text-lg sm:leading-snug"
          >
            {ended ? (
              courseTitle
            ) : (
              <Link
                to={PATHS.student.course(deliveryId)}
                className={cn(
                  stretchedLinkClass,
                  'group-hover:underline group-hover:underline-offset-4',
                )}
              >
                {courseTitle}
              </Link>
            )}
          </Heading>
          <p className="mt-1 wrap-break-word text-xs sm:text-sm">
            {[course.deliveryLabel, details?.academicYear].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5">
        {details?.course.description && (
          <p className="line-clamp-2 wrap-break-word text-sm text-neutral-600">
            {details.course.description}
          </p>
        )}
        <div className="mt-auto space-y-3 text-sm font-medium text-neutral-700">
          {total > 0 && (
            <p className="flex items-start gap-2">
              <BookOpen className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {completed} of {total} released lessons done
              </span>
            </p>
          )}
          {course.assignmentsToDo > 0 && (
            <p
              className={cn(
                'flex items-start gap-2',
                isPastDue(course.nextDueAt) && 'text-danger-ink',
              )}
            >
              <ClipboardList
                className="mt-0.5 size-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="min-w-0 wrap-break-word">{describeWork(course)}</span>
            </p>
          )}
        </div>
        <CourseFooter course={course} completed={completed} isNext={isNext} />
      </div>
    </article>
  );
}
