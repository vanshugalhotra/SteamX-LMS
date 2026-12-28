import type { ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Lesson heading with the course content toggle, above whatever state the content is in. */
export function StudentLessonViewer({
  title,
  place,
  outlineOpen,
  onToggleOutline,
  children,
}: {
  title: string;
  /** Where the lesson sits, e.g. "Module 2 · Lesson 1 of 3". */
  place: string;
  outlineOpen: boolean;
  onToggleOutline: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-4">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-gray-600">{place}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={outlineOpen ? 'Hide course content' : 'Show course content'}
            aria-controls="student-course-outline"
            aria-expanded={outlineOpen}
            onClick={onToggleOutline}
          >
            {outlineOpen ? (
              <PanelRightClose className="size-4" aria-hidden="true" />
            ) : (
              <PanelRightOpen className="size-4" aria-hidden="true" />
            )}
            Course content
          </Button>
        </div>
        <h1
          id="student-lesson-title"
          tabIndex={-1}
          className="wrap-break-word text-2xl font-semibold text-brand-navy"
        >
          {title}
        </h1>
      </header>
      {children}
    </div>
  );
}
