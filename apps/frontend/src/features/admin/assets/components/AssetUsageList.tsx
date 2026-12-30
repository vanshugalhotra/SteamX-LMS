import { ChevronRight, FileText } from 'lucide-react';
import { Link } from 'react-router';
import { cardClass } from '@/components/ui/card-styles';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { EmptyState } from '@/components/ui/empty-state';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { AssetDetail } from '../model/types';

interface AssetUsageListProps {
  usedIn: AssetDetail['usedIn'];
  /** Background of the row icons, in the asset's colour. */
  tint: string;
}

export function AssetUsageList({ usedIn, tint }: AssetUsageListProps) {
  const hidden = usedIn.total - usedIn.items.length;

  return (
    <section aria-labelledby="asset-usage-title" className={cardClass}>
      <h2 id="asset-usage-title" className="text-lg font-semibold">
        Where it&apos;s used
      </h2>
      {usedIn.items.length === 0 ? (
        <EmptyState
          compact
          icon={FileText}
          title="Not used in any lesson yet"
          description="Open a lesson and choose this asset from the Asset Library to add it."
        />
      ) : (
        <ul className="-mx-3 mt-3 -mb-3 divide-y divide-border">
          {usedIn.items.map((item) => (
            <li key={item.lessonId}>
              <Link
                to={PATHS.admin.lessonEdit(item.lessonId)}
                className="group flex items-center gap-3 rounded-lg p-3 transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-lg text-neutral-900',
                    tint,
                  )}
                >
                  <FileText className="size-5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere text-sm font-semibold text-neutral-900 group-hover:text-primary-dark">
                    {item.lessonTitle}
                  </span>
                  <span className="mt-0.5 block wrap-anywhere text-xs text-neutral-600">
                    {item.courseTitle} · {item.moduleTitle}
                  </span>
                </span>
                <CourseStatusBadge status={item.lessonStatus} />
                <ChevronRight
                  className="size-4 shrink-0 text-neutral-400 group-hover:text-primary-dark"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="mt-3 text-sm text-neutral-600">and {hidden} more.</p>}
    </section>
  );
}
