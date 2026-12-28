import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { rowClass } from '../student-styles';

/** Shows nothing while the result is hidden (`null`). */
export function AnswerMark({ isCorrect }: { isCorrect: boolean | null | undefined }) {
  if (typeof isCorrect !== 'boolean') return null;
  return <Badge variant={isCorrect ? 'success' : 'danger'}>{isCorrect ? 'Right' : 'Wrong'}</Badge>;
}

export function QuestionCard({ children }: { children: ReactNode }) {
  return <li className={`${rowClass} min-w-0`}>{children}</li>;
}

export function QuestionError({ id, children }: { id: string; children: string | undefined }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-sm text-danger">
      {children}
    </p>
  );
}
