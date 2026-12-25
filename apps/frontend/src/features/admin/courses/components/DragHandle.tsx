import { GripVertical } from 'lucide-react';
import type { DragHandleProps } from '@/lib/use-drag-reorder';

/** Mouse only, so it is hidden on phones and from screen readers. The row menu has Move actions. */
export function DragHandle({ disabled, ...handlers }: DragHandleProps & { disabled: boolean }) {
  return (
    <span
      aria-hidden="true"
      title="Drag to reorder"
      draggable={!disabled}
      className="hidden shrink-0 cursor-grab text-gray-400 hover:text-gray-600 sm:block"
      {...handlers}
    >
      <GripVertical className="size-4" />
    </span>
  );
}
