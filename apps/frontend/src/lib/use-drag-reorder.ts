// Drag to reorder for a vertical list, without a library. The item follows the pointer, the others
// slide out of its way, and the page scrolls near its edges.
import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { flushSync } from 'react-dom';

/** Movement before a press counts as a drag. */
const DRAG_START_PX = 4;
const SLIDE_MS = 160;
/** The caller normally shows the new order at once. After this the item goes back. */
const ORDER_TIMEOUT_MS = 500;
/** Large enough to start scrolling below the sticky page header. */
const SCROLL_EDGE_PX = 120;
const SCROLL_MAX_PX_PER_FRAME = 16;

/** Where an item sits without any movement, measured from the top of the list. */
export interface Slot {
  top: number;
  height: number;
}

/** The index the dragged item would take: it passes a neighbour once it covers half of it. */
export function getDropIndex(slots: Slot[], from: number, draggedTop: number): number {
  const draggedBottom = draggedTop + slots[from].height;
  const middle = ({ top, height }: Slot) => top + height / 2;
  const firstBelow = slots.findIndex((slot, index) => index < from && draggedTop < middle(slot));
  if (firstBelow !== -1) return firstBelow;
  return slots.reduce(
    (to, slot, index) => (index > from && draggedBottom > middle(slot) ? index : to),
    from,
  );
}

/** How far the others move to close the gap: the height of the dragged item plus the spacing. */
function getStep(slots: Slot[], from: number): number {
  const dragged = slots[from];
  if (from + 1 < slots.length) return slots[from + 1].top - dragged.top;
  if (from === 0) return 0;
  const previous = slots[from - 1];
  return dragged.top + dragged.height - (previous.top + previous.height);
}

/** Scrolls only towards where the pointer went, and only until that end of the list is in view. */
function getScrollSpeed(
  pointerY: number,
  startY: number,
  list: { top: number; bottom: number },
): number {
  const bottomEdge = window.innerHeight - SCROLL_EDGE_PX;
  const speed = (depth: number) => Math.min(depth / SCROLL_EDGE_PX, 1) * SCROLL_MAX_PX_PER_FRAME;
  if (pointerY < startY && pointerY < SCROLL_EDGE_PX && list.top < SCROLL_EDGE_PX) {
    return -speed(SCROLL_EDGE_PX - pointerY);
  }
  if (pointerY > startY && pointerY > bottomEdge && list.bottom > bottomEdge) {
    return speed(pointerY - bottomEdge);
  }
  return 0;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Items must be siblings in the order of `ids`. Dragging does not work from the keyboard, so every
 * list also needs Move up / Move down actions. Lists can be nested.
 */
export function useDragReorder(
  ids: string[],
  onReorder: (fromIndex: number, toIndex: number) => void,
) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const endDrag = useRef<(() => void) | null>(null);
  const keepInPlace = useRef<{ element: HTMLElement; top: number } | null>(null);
  const order = ids.join(' ');

  // The new order is on the page (or the list changed or went away), so drop the drag styles
  // before the browser paints. Otherwise the items would jump.
  useLayoutEffect(
    () => () => {
      endDrag.current?.();
    },
    [order],
  );

  // A list may change height when a drag starts or ends, e.g. by collapsing its items.
  useLayoutEffect(() => {
    if (!keepInPlace.current) return;
    const { element, top } = keepInPlace.current;
    keepInPlace.current = null;
    const moved = element.getBoundingClientRect().top - top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: 'instant' });
  }, [draggedId]);

  const press = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    const handle = event.currentTarget;
    const item = handle.closest<HTMLElement>('[data-drag-item]');
    const list = item?.parentElement;
    const from = ids.indexOf(id);
    if (event.button !== 0 || !event.isPrimary || endDrag.current) return;
    if (!item || !list || from === -1) return;

    const { pointerId, clientY: startY } = event;
    const grabOffset = startY - item.getBoundingClientRect().top;
    const slideMs = prefersReducedMotion() ? 0 : SLIDE_MS;
    const listeners = new AbortController();
    let elements: HTMLElement[] = [];
    let slots: Slot[] = [];
    let pointerY = startY;
    let to = from;
    let dragging = false;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const place = () => {
      const dragged = slots[from];
      const last = slots[slots.length - 1];
      const wanted = pointerY - grabOffset - list.getBoundingClientRect().top;
      const lowest = last.top + last.height - dragged.height;
      const top = Math.min(Math.max(wanted, slots[0].top), lowest);
      const step = getStep(slots, from);
      to = getDropIndex(slots, from, top);
      elements.forEach((element, index) => {
        let offset = 0;
        if (index === from) offset = top - dragged.top;
        else if (index > from && index <= to) offset = -step;
        else if (index < from && index >= to) offset = step;
        element.style.transform = `translateY(${String(offset)}px)`;
      });
    };

    const scrollNearEdge = () => {
      const listTop = list.getBoundingClientRect().top;
      const last = slots[slots.length - 1];
      const speed = getScrollSpeed(pointerY, startY, {
        top: listTop + slots[0].top,
        bottom: listTop + last.top + last.height,
      });
      if (speed !== 0) {
        window.scrollBy({ top: speed, behavior: 'instant' });
        place();
      }
      frame = requestAnimationFrame(scrollNearEdge);
    };

    const start = () => {
      dragging = true;
      const itemTop = item.getBoundingClientRect().top;
      keepInPlace.current = { element: item, top: itemTop };
      // The list must have its dragging layout before it is measured.
      flushSync(() => {
        setDraggedId(id);
      });
      // If the page got too short to scroll the item back under the pointer, add the missing space.
      const missing = itemTop - item.getBoundingClientRect().top;
      if (missing > 0) list.style.paddingTop = `${String(missing)}px`;
      if (missing < 0) {
        list.style.paddingBottom = `${String(-missing)}px`;
        window.scrollBy({ top: -missing, behavior: 'instant' });
      }
      // Keeps the grabbing cursor, and the pointer events when it passes over an embedded video.
      handle.setPointerCapture(pointerId);
      document.body.style.userSelect = 'none';
      const listTop = list.getBoundingClientRect().top;
      elements = [...list.children].filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child.dataset.dragItem !== undefined,
      );
      slots = elements.map((element) => {
        const { top, height } = element.getBoundingClientRect();
        return { top: top - listTop, height };
      });
      elements.forEach((element, index) => {
        element.style.transition = index === from ? 'none' : `transform ${String(slideMs)}ms ease`;
      });
      frame = requestAnimationFrame(scrollNearEdge);
    };

    const stopFollowing = () => {
      listeners.abort();
      cancelAnimationFrame(frame);
      document.body.style.userSelect = '';
    };

    const end = () => {
      stopFollowing();
      clearTimeout(timer);
      endDrag.current = null;
      if (!dragging) return;
      for (const element of elements) {
        element.style.transform = '';
        element.style.transition = '';
      }
      keepInPlace.current = { element: item, top: item.getBoundingClientRect().top };
      list.style.paddingTop = '';
      list.style.paddingBottom = '';
      setDraggedId(null);
    };

    const drop = () => {
      if (!dragging) {
        end();
        return;
      }
      stopFollowing();
      const dragged = slots[from];
      const target = slots[to];
      const top = to > from ? target.top + target.height - dragged.height : target.top;
      item.style.transition = `transform ${String(slideMs)}ms ease`;
      item.style.transform = `translateY(${String(top - dragged.top)}px)`;
      timer = setTimeout(() => {
        if (to === from) {
          end();
          return;
        }
        // The items keep their places until the new order arrives and ends the drag.
        timer = setTimeout(end, ORDER_TIMEOUT_MS);
        onReorder(from, to);
      }, slideMs);
    };

    endDrag.current = end;
    const options = { signal: listeners.signal };
    window.addEventListener(
      'pointermove',
      (move) => {
        if (move.pointerId !== pointerId) return;
        pointerY = move.clientY;
        if (!dragging && Math.abs(pointerY - startY) < DRAG_START_PX) return;
        if (!dragging) start();
        place();
      },
      options,
    );
    window.addEventListener(
      'pointerup',
      (up) => {
        if (up.pointerId === pointerId) drop();
      },
      options,
    );
    window.addEventListener('pointercancel', end, options);
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key === 'Escape') end();
      },
      options,
    );
  };

  return {
    /** The item being moved, to lift it above the others. */
    draggedId,
    /** Spread on each item. */
    itemProps: { 'data-drag-item': '' },
    /** Spread on the handle inside the item. It also needs `touch-action: none`. */
    handleProps: (id: string) => ({
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        press(event, id);
      },
    }),
  };
}

export type DragHandleProps = ReturnType<ReturnType<typeof useDragReorder>['handleProps']>;
