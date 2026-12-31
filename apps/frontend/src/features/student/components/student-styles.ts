/** Shared look of the student pages. Change a value here, not on one page. */

/** Space between the blocks of a page. */
export const pageClass = 'space-y-6';

/** The h1 of every page. */
export const pageTitleClass = 'text-xl font-semibold wrap-break-word text-heading';

/** The h2 of a section or card. */
export const sectionTitleClass = 'text-lg font-semibold wrap-break-word text-heading';

/** Placeholder for loading content. Add a height. */
export const loadingClass = 'animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none';

/** Grid of course cards. Three per row at most, fewer where a card would be under 18rem wide. */
export const courseGridClass =
  'grid min-w-0 gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,max(18rem,33.333%-1rem)),1fr))]';

/** A link that fills one row of a dashboard panel. */
export const dashboardRowClass =
  'group flex min-w-0 items-start gap-3 rounded-lg p-2 text-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none';
