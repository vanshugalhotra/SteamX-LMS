import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import type { StudentLearningLesson } from '../model/types';

export function StudentLessonNavigation({
  deliveryId,
  lessonId,
  lessons,
}: {
  deliveryId: string;
  lessonId: string;
  lessons: StudentLearningLesson[];
}) {
  const currentIndex = lessons.findIndex((lesson) => lesson.id === lessonId);
  const previous = currentIndex > 0 ? lessons[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? lessons[currentIndex + 1] : undefined;

  return (
    <nav
      aria-label="Lesson navigation"
      className="flex items-center justify-between gap-4 border-t border-gray-200 pt-4"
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
      {next ? (
        <ButtonLink to={PATHS.student.lesson(deliveryId, next.id)} variant="dark" size="default">
          Next lesson
          <ChevronRight className="size-4" aria-hidden="true" />
        </ButtonLink>
      ) : (
        <Button type="button" variant="dark" size="default" disabled>
          Next lesson
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      )}
    </nav>
  );
}
