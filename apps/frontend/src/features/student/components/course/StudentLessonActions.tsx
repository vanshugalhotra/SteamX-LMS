/** The end of a lesson: complete it, or go to the one before or after. Render with key={lesson.id}: a save that ends
 * after the student opened another lesson must not move them or show its error there. */
import { useEffect, useId, useRef } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PortalIcon } from '@/components/PortalIcon';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Spinner } from '@/components/ui/spinner';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import {
  ACCESS_ENDED_MESSAGE,
  getCourseProblem,
  LESSON_HIDDEN_MESSAGE,
} from '../../model/course-problem';
import type { StudentLearningLesson } from '../../model/types';
import { useCompleteStudentLesson } from '../../queries';

function getSaveError(error: unknown) {
  const problem = getCourseProblem(error);
  if (problem === 'ended') return ACCESS_ENDED_MESSAGE;
  if (problem === 'missing') return LESSON_HIDDEN_MESSAGE;
  return `We couldn't save this. ${getErrorMessage(error)}`;
}

function LessonLink({
  to,
  label,
  title,
  forward = false,
  strong = false,
}: {
  to: string;
  label: string;
  title: string;
  forward?: boolean;
  strong?: boolean;
}) {
  const Arrow = forward ? ArrowRight : ArrowLeft;
  return (
    <Link
      to={to}
      className={cn(
        'group flex min-h-18 min-w-0 items-center gap-3 p-3 text-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:px-6',
        forward && 'flex-row-reverse text-right',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full',
          strong ? 'bg-secondary text-secondary-foreground' : 'bg-neutral-100 text-neutral-900',
        )}
      >
        <Arrow
          className={cn(
            'size-4 transition-transform',
            forward
              ? 'motion-safe:group-hover:translate-x-0.5'
              : 'motion-safe:group-hover:-translate-x-0.5',
          )}
          strokeWidth={2}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-neutral-600">{label}</span>{' '}
        <span className="line-clamp-2 wrap-break-word font-medium text-neutral-900">{title}</span>
      </span>
    </Link>
  );
}

export function StudentLessonActions({
  deliveryId,
  lesson,
  previous,
  next,
  canComplete,
}: {
  deliveryId: string;
  lesson: StudentLearningLesson;
  previous: StudentLearningLesson | undefined;
  next: StudentLearningLesson | undefined;
  /** False until the lesson content is on screen. */
  canComplete: boolean;
}) {
  const navigate = useNavigate();
  const completion = useCompleteStudentLesson();
  const hintId = useId();
  const backRef = useRef<HTMLAnchorElement>(null);
  const done = lesson.completed || completion.isSuccess;

  // On the last lesson the pressed button disappears, which would drop keyboard focus.
  useEffect(() => {
    if (completion.isSuccess) backRef.current?.focus();
  }, [completion.isSuccess]);

  const complete = () => {
    completion.mutate(
      { deliveryId, lessonId: lesson.id },
      {
        onSuccess: () => {
          toast.success(`${lesson.title} completed`);
          if (next) void navigate(PATHS.student.lesson(deliveryId, next.id));
        },
      },
    );
  };

  const showStatus = done || canComplete;
  if (!showStatus && !previous && !next) return null;

  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-white">
      {completion.isError && (
        <div className="p-4">
          <Alert>{getSaveError(completion.error)}</Alert>
        </div>
      )}
      {showStatus && (
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {done ? (
            <p role="status" className="flex items-center gap-3 font-semibold text-neutral-900">
              <PortalIcon name="grades" className="size-10 [&>svg]:size-8" />
              Lesson completed
            </p>
          ) : (
            <div>
              <p className="font-semibold text-neutral-900">Finished this lesson?</p>
              <p id={hintId} className="text-xs text-neutral-600">
                You can&apos;t undo completing a lesson.
              </p>
            </div>
          )}
          {!done && (
            <Button disabled={completion.isPending} aria-describedby={hintId} onClick={complete}>
              {completion.isPending ? <Spinner /> : <Check aria-hidden="true" />}
              {completion.isPending
                ? 'Saving completion…'
                : next
                  ? 'Complete and continue'
                  : 'Mark as complete'}
            </Button>
          )}
          {done && !next && (
            <ButtonLink ref={backRef} to={PATHS.student.course(deliveryId)}>
              Back to course
            </ButtonLink>
          )}
        </div>
      )}
      {(previous ?? next) && (
        <nav aria-label="Lesson navigation" className="grid grid-cols-2 divide-x divide-border">
          {previous ? (
            <LessonLink
              to={PATHS.student.lesson(deliveryId, previous.id)}
              label="Previous"
              title={previous.title}
            />
          ) : (
            <span />
          )}
          {next && (
            <LessonLink
              to={PATHS.student.lesson(deliveryId, next.id)}
              label="Next lesson"
              title={next.title}
              forward
              // The one thing left to do on a finished lesson.
              strong={done}
            />
          )}
        </nav>
      )}
    </div>
  );
}
