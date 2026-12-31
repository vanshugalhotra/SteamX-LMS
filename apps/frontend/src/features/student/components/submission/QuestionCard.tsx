import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** The list the questions sit in, inside a bordered panel. */
export const questionListClass = 'divide-y divide-border';

/** The question itself, as a label, legend or heading. */
export const promptClass =
  'block font-sans text-base font-semibold whitespace-pre-wrap wrap-anywhere text-neutral-900';

/** Shows nothing while the result is hidden (`null`). */
export function AnswerMark({ isCorrect }: { isCorrect: boolean | null | undefined }) {
  if (typeof isCorrect !== 'boolean') return null;
  return <Badge variant={isCorrect ? 'success' : 'danger'}>{isCorrect ? 'Right' : 'Wrong'}</Badge>;
}

export function QuestionCard({
  position,
  answered = false,
  children,
}: {
  position: number;
  /** Colours the number, so a student can spot what is still open. */
  answered?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex min-w-0 gap-3 px-4 py-5 sm:gap-4 sm:px-6 sm:py-6">
      {/* Spoken with the question instead: see `QuestionNumber`. */}
      <span
        aria-hidden="true"
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors',
          answered ? 'bg-secondary text-secondary-foreground' : 'bg-neutral-200 text-neutral-900',
        )}
      >
        {position}
      </span>
      <div className="@container min-w-0 flex-1 pt-1">{children}</div>
    </li>
  );
}

/** The number for screen readers, which can't see the one beside the question. */
export function QuestionNumber({ position }: { position: number }) {
  return <span className="sr-only">{position}. </span>;
}

export function QuestionError({ id, children }: { id: string; children: string | undefined }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-sm font-medium text-danger">
      {children}
    </p>
  );
}
