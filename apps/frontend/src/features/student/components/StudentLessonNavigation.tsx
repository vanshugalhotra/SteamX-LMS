import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import type { StudentLearningLesson } from '../model/types';
import type { ReactNode } from 'react';

export function StudentLessonNavigation({
  deliveryId,
  lessonId,
  lessons,
  completionAction,
}: {
  deliveryId: string;
  lessonId: string;
  lessons: StudentLearningLesson[];
  completionAction: ReactNode;
}) {
  const currentIndex = lessons.findIndex((lesson) => lesson.id === lessonId);
  const previous = currentIndex > 0 ? lessons[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? lessons[currentIndex + 1] : undefined;

  return (
    <nav
      aria-label="Lesson navigation"
      className="flex flex-col gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
    >
      {previous ? (
        <ButtonLink
          to={PATHS.student.lesson(deliveryId, previous.id)}
          variant="secondary"
          size="default"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Previous
        </ButtonLink>
      ) : (
        <Button type="button" variant="secondary" size="default" disabled>
          <ChevronLeft className="size-4" aria-hidden="true" />
          Previous
        </Button>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {completionAction}
        {next ? (
          <ButtonLink
            to={PATHS.student.lesson(deliveryId, next.id)}
            variant="secondary"
            size="default"
          >
            Next lesson
            <ChevronRight className="size-4" aria-hidden="true" />
          </ButtonLink>
        ) : (
          <Button type="button" variant="secondary" size="default" disabled>
            Next lesson
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </nav>
  );
}
