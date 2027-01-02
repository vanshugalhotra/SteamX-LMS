/** The lesson as one sheet: a heading in the course's colour, then whatever state the content is in. */
import type { ReactNode } from 'react';
import { Check, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { pageTitleClass } from '../student-styles';

export function StudentLessonViewer({
  title,
  place,
  thumbnail,
  completed,
  outlineOpen,
  onToggleOutline,
  children,
}: {
  title: string;
  /** Where the lesson sits, e.g. "Module 2: Make it move · Lesson 1 of 3". */
  place: string;
  thumbnail: CourseThumbnailKey;
  completed: boolean;
  outlineOpen: boolean;
  onToggleOutline: () => void;
  children: ReactNode;
}) {
  return (
    // No `overflow-hidden`: parts of the lesson stick to the top while scrolling.
    <article className="min-w-0 rounded-lg border border-border bg-white">
      <header className="relative isolate flex flex-wrap items-center gap-4 rounded-t-lg p-4 sm:flex-nowrap sm:p-6">
        <CourseTint className={cn('opacity-50', COURSE_THUMBNAILS[thumbnail].sky)} />
        <CourseCover thumbnail={thumbnail} className="size-20 shrink-0 rounded-lg max-sm:hidden" />
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <p className="wrap-break-word text-sm text-neutral-700">{place}</p>
          <h1 id="student-lesson-title" tabIndex={-1} className={`${pageTitleClass} mt-1`}>
            {title}
          </h1>
          {completed && (
            <Badge variant="success" className="mt-2">
              <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
              Completed
            </Badge>
          )}
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={outlineOpen ? 'Hide course content' : 'Show course content'}
          aria-controls="student-course-outline"
          aria-expanded={outlineOpen}
          onClick={onToggleOutline}
          className="sm:self-start"
        >
          {outlineOpen ? (
            <PanelRightClose aria-hidden="true" />
          ) : (
            <PanelRightOpen aria-hidden="true" />
          )}
          Course content
        </Button>
      </header>
      <div className="min-w-0 p-4 sm:p-6">{children}</div>
    </article>
  );
}
