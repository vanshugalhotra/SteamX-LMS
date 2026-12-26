import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { BackButton } from '@/components/BackButton';

export interface BreadcrumbItem {
  label: string;
  /** Leave out on the last item: it is the current page. */
  to?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  /** Starts the row with a Back arrow. After a direct link it opens this path. */
  backFallback?: string;
}

export function Breadcrumb({ items, backFallback }: BreadcrumbProps) {
  const trail = (
    <nav aria-label="Breadcrumb">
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

  if (backFallback === undefined) return trail;
  return (
    <div className="-ml-2 flex items-center gap-1">
      <BackButton fallbackPath={backFallback} iconOnly />
      {trail}
    </div>
  );
}
