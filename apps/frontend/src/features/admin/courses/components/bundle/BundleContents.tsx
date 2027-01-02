import { cn } from '@/lib/utils';

export interface BundleContentsItem {
  /** Id of the section on the page. */
  id: string;
  /** Module number; the assignment groups have none. */
  number?: number;
  title: string;
  info: string;
}

function jumpTo(id: string) {
  const section = document.getElementById(id);
  section?.scrollIntoView({ block: 'start' });
  section?.focus({ preventScroll: true });
}

/** Stays in view beside a long course. Hidden on smaller screens, where it would push the course down. */
export function BundleContents({
  items,
  numberClass,
}: {
  items: BundleContentsItem[];
  numberClass: string;
}) {
  return (
    <nav
      aria-labelledby="bundle-contents-title"
      className="scrollbar-subtle rounded-lg border border-border bg-white p-2 max-xl:hidden xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto"
    >
      <h2
        id="bundle-contents-title"
        className="px-2 pt-1 pb-2 font-sans text-sm font-semibold text-neutral-900"
      >
        On this page
      </h2>
      <ol>
        {items.map(({ id, number, title, info }) => (
          // A line sets the assignment groups apart from the modules.
          <li
            key={id}
            className={cn(
              number === undefined &&
                'mt-1 border-t border-border pt-1 first:mt-0 first:border-t-0',
            )}
          >
            <a
              href={`#${id}`}
              // A hash in the URL would add a step to the Back button for every jump.
              onClick={(event) => {
                event.preventDefault();
                jumpTo(id);
              }}
              className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
            >
              {number !== undefined && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm text-xs font-semibold text-neutral-900 tabular-nums',
                    numberClass,
                  )}
                >
                  {number}
                </span>
              )}
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm font-medium wrap-anywhere text-neutral-800">
                  {title}
                </span>
                <span className="block text-xs text-neutral-600">{info}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
