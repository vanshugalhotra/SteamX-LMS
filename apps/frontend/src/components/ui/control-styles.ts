/** Shared look for text-like controls (input, textarea, select) so they stay identical. */
export const controlClass = [
  'w-full min-w-0 rounded-lg border border-input bg-white text-base text-foreground transition-[border-color,box-shadow] outline-none sm:text-sm',
  'placeholder:text-muted-foreground hover:border-neutral-500',
  // Focus = border plus a 1px ring in the same colour: reads as one clean 2px edge, no gap.
  'focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary',
  'aria-invalid:border-danger aria-invalid:focus-visible:border-danger aria-invalid:focus-visible:ring-danger',
  'disabled:cursor-not-allowed disabled:border-neutral-300 disabled:bg-neutral-50 disabled:text-neutral-500',
  'motion-reduce:transition-none',
].join(' ');

/**
 * Read-only: visibly locked (grey fill, no hover) but still readable and selectable. Only for input
 * and textarea: CSS counts every <select> as read-only, so there it would grey out working menus.
 */
export const readOnlyClass =
  'read-only:border-neutral-300 read-only:bg-neutral-50 read-only:text-neutral-700 read-only:hover:border-neutral-300';
