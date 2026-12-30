import { GripVertical } from 'lucide-react';
import type { DragHandleProps } from '@/lib/use-drag-reorder';

/** Mouse only, so it is hidden on phones and from screen readers. The row menu has Move actions. */
export function DragHandle({ disabled, ...handlers }: DragHandleProps & { disabled: boolean }) {
  return (
    <span
      aria-hidden="true"
      title="Drag to reorder"
      draggable={!disabled}
      className="relative z-10 hidden shrink-0 cursor-grab text-neutral-400 hover:text-neutral-700 sm:block"
      {...handlers}
    >
      <GripVertical className="size-4" />
    </span>
  );
}
