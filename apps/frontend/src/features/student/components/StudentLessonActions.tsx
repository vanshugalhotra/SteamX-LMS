/** Previous, next and complete buttons of one lesson. Render with key={lesson.id}: a save that ends
 * after the student opened another lesson must not move them or show its error there. */
import { useEffect, useId, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Spinner } from '@/components/ui/spinner';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import {
  ACCESS_ENDED_MESSAGE,
  getCourseProblem,
  LESSON_HIDDEN_MESSAGE,
} from '../model/course-problem';
import type { StudentLearningLesson } from '../model/types';
import { useCompleteStudentLesson } from '../queries';

const mainActionClass = 'bg-brand-coral text-brand-navy hover:bg-brand-coral hover:brightness-95';

function getSaveError(error: unknown) {
  const problem = getCourseProblem(error);
  if (problem === 'ended') return ACCESS_ENDED_MESSAGE;
  if (problem === 'missing') return LESSON_HIDDEN_MESSAGE;
  return `We couldn't save this. ${getErrorMessage(error)}`;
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

  return (
    <div className="space-y-3 border-t border-gray-200 pt-4">
      {completion.isError && <Alert>{getSaveError(completion.error)}</Alert>}
      <nav
        aria-label="Lesson navigation"
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
      >
        {previous && (
          <ButtonLink to={PATHS.student.lesson(deliveryId, previous.id)} variant="secondary">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Previous
          </ButtonLink>
        )}
        <div className="flex flex-col gap-3 sm:ml-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          {done && (
            <p
              role="status"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-navy"
            >
              <Check className="size-4" aria-hidden="true" />
              Lesson completed
            </p>
          )}
          {next && (
            <ButtonLink
              to={PATHS.student.lesson(deliveryId, next.id)}
              variant="secondary"
              className={done ? mainActionClass : undefined}
            >
              Next lesson
              <ChevronRight className="size-4" aria-hidden="true" />
            </ButtonLink>
          )}
          {!next && done && (
            <ButtonLink
              ref={backRef}
              to={PATHS.student.course(deliveryId)}
              className={mainActionClass}
            >
              Back to course
            </ButtonLink>
          )}
          {!done && canComplete && (
            <Button
              disabled={completion.isPending}
              aria-describedby={hintId}
              onClick={complete}
              className={mainActionClass}
            >
              {completion.isPending ? <Spinner /> : <Check className="size-4" aria-hidden="true" />}
              {completion.isPending
                ? 'Saving completion…'
                : next
                  ? 'Complete and continue'
                  : 'Mark as complete'}
            </Button>
          )}
        </div>
      </nav>
      {!done && canComplete && (
        <p id={hintId} className="text-xs text-gray-600 sm:text-right">
          You can&apos;t undo completing a lesson.
        </p>
      )}
    </div>
  );
}
