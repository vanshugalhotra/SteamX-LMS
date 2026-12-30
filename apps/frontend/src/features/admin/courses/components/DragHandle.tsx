import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DragHandleProps } from '@/lib/use-drag-reorder';

/** Hidden on phones, to save space, and from screen readers. The row menu has Move actions. */
export function DragHandle({
  disabled,
  onPointerDown,
}: DragHandleProps & { disabled: boolean }) {
  return (
    <span
      aria-hidden="true"
      title="Drag to reorder"
      className={cn(
        // The negative margin gives a larger area to grab without moving the row content.
        'relative z-10 -m-2.5 hidden size-9 shrink-0 touch-none place-items-center rounded-lg text-neutral-400 select-none sm:grid',
        disabled
          ? 'opacity-50'
          : 'cursor-grab hover:bg-neutral-100 hover:text-neutral-700 active:cursor-grabbing',
      )}
      onPointerDown={disabled ? undefined : onPointerDown}
    >
      <GripVertical className="size-4" />
    </span>
  );
}
