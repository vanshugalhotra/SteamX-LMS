import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { StudentLessonContent } from './StudentLessonContent';
import { StudentLessonState } from './StudentLessonChrome';
import type { StudentLearningLessonContent } from '../model/types';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

export type StudentLessonContentState =
  | { status: 'loading' }
  | { status: 'access-denied' }
  | { status: 'unavailable'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; content: StudentLearningLessonContent };

export function StudentLessonViewer({
  title,
  modulePosition,
  lessonPosition,
  deliveryId,
  lessonId,
  state,
  onRetry,
  outlineOpen,
  onToggleOutline,
}: {
  title: string;
  modulePosition: number;
  lessonPosition: number;
  deliveryId: string;
  lessonId: string;
  state: StudentLessonContentState;
  onRetry: () => void;
  outlineOpen: boolean;
  onToggleOutline: () => void;
}) {
  return (
    <div className="min-w-0 space-y-4">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold tracking-wide text-gray-600">
            MODULE {modulePosition} <span aria-hidden="true">·</span> LESSON {lessonPosition}
          </p>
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
          className="text-2xl font-semibold text-brand-navy"
        >
          {title}
        </h1>
      </header>
      {state.status === 'loading' ? (
        <div
          role="status"
          aria-label="Loading lesson content"
          className="grid min-h-64 place-items-center rounded-3xl bg-white p-8 shadow-sm"
        >
          <Spinner className="size-8 border-4 text-brand-teal" />
        </div>
      ) : state.status === 'access-denied' ? (
        <StudentLessonState
          title="Lesson access denied"
          message="Your access to this lesson is inactive or expired. Ask your school to renew access."
          onRetry={onRetry}
          accessDenied
        />
      ) : state.status === 'unavailable' ? (
        <StudentLessonState title="Lesson unavailable" message={state.message} retryable={false} />
      ) : state.status === 'error' ? (
        <StudentLessonState
          title="Lesson content couldn't be loaded"
          message={state.message}
          onRetry={onRetry}
        />
      ) : (
        <div className="min-w-0 rounded-3xl bg-white p-5 shadow-sm sm:p-8">
          <StudentLessonContent
            deliveryId={deliveryId}
            lessonId={lessonId}
            content={state.content}
          />
        </div>
      )}
    </div>
  );
}
