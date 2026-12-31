import { CircleDot, FileUp, TextCursorInput, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AssignmentItemType } from '../model/types';

const TILES: Record<AssignmentItemType, { icon: LucideIcon; tone: string }> = {
  SINGLE_CHOICE: { icon: CircleDot, tone: 'bg-teal-100' },
  TEXT: { icon: TextCursorInput, tone: 'bg-yellow-100' },
  FILE_UPLOAD: { icon: FileUp, tone: 'bg-magenta-100' },
};

/** Decorative: the name of the question type is always written next to it. */
export function QuestionTypeTile({
  type,
  className = 'size-8',
}: {
  type: AssignmentItemType;
  className?: string;
}) {
  const { icon: Icon, tone } = TILES[type];
  return (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-lg', tone, className)}
    >
      <Icon className="size-1/2 text-neutral-800" strokeWidth={1.75} />
    </span>
  );
}
