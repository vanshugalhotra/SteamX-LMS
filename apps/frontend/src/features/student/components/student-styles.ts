/** Shared look of the student pages. Change a value here, not on one page. */

/** Space between the blocks of a page. */
export const pageClass = 'space-y-6';

/** The h1 of every page. */
export const pageTitleClass = 'text-xl font-semibold wrap-break-word text-heading';

/** The h2 of a section or card. */
export const sectionTitleClass = 'text-lg font-semibold wrap-break-word text-heading';

/** A bordered row inside a card. */
export const rowClass = 'rounded-lg border border-border p-4';

/** Placeholder for loading content. Add a height. */
export const loadingClass = 'animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none';

/** Grid of course cards. Fits as many columns as the space allows, so a card is never squeezed. */
export const courseGridClass =
  'grid min-w-0 gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]';
