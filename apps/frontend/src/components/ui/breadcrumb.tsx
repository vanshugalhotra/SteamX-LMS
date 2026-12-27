import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { BackButton } from '@/components/BackButton';

export interface BreadcrumbItem {
  label: string;
  /** Leave out on the last item: it is the current page. */
  to?: string;
  /** Router state for the link, e.g. the list that page goes back to. */
  state?: unknown;
}

/** A Back arrow, then the trail. After a direct link the arrow opens the nearest linked parent. */
export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  const parentPath = items.reduce<string | undefined>((path, item) => item.to ?? path, undefined);
  const trail = (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-neutral-600">
        {items.map((item, index) => (
          <Fragment key={`${item.label}-${String(index)}`}>
            {index > 0 && (
              <li aria-hidden="true" className="text-neutral-400">
                <ChevronRight className="size-4" strokeWidth={1.75} />
              </li>
            )}
            <li className="min-w-0">
              {item.to ? (
                <Link
                  to={item.to}
                  state={item.state}
                  className="rounded-sm hover:text-primary-dark hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current="page" className="block truncate font-medium text-neutral-900">
                  {item.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );

  if (parentPath === undefined) return trail;
  return (
    <div className="-ml-2 flex items-center gap-1">
      <BackButton fallbackPath={parentPath} />
      {trail}
    </div>
  );
}
