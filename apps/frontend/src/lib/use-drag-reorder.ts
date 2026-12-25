import { useState, type DragEvent } from 'react';

/**
 * Drag and drop for a vertical list, without a library. Native drag does not work on touch or
 * keyboard, so every list also needs Move up / Move down actions. Lists can be nested: each one
 * ignores drags that started in another.
 */
export function useDragReorder(
  ids: string[],
  onReorder: (fromIndex: number, toIndex: number) => void,
) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const reset = () => {
    setDraggedId(null);
    setDropTargetId(null);
  };

  return {
    /** The item under the pointer, to highlight. */
    dropTargetId,
    /** Spread on the element that receives the drop. */
    itemProps: (id: string) => ({
      onDragLeave: (event: DragEvent) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        setDropTargetId((current) => (current === id ? null : current));
      },
      onDragOver: (event: DragEvent) => {
        if (draggedId === null || draggedId === id) return;
        event.preventDefault();
        setDropTargetId(id);
      },
      onDrop: (event: DragEvent) => {
        if (draggedId === null) return;
        event.preventDefault();
        const fromIndex = ids.indexOf(draggedId);
        const toIndex = ids.indexOf(id);
        reset();
        if (fromIndex !== -1 && fromIndex !== toIndex) onReorder(fromIndex, toIndex);
      },
    }),
    /** Spread on the draggable handle. */
    handleProps: (id: string) => ({
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
        setDraggedId(id);
      },
      onDragEnd: reset,
    }),
  };
}

export type DragHandleProps = ReturnType<ReturnType<typeof useDragReorder>['handleProps']>;
