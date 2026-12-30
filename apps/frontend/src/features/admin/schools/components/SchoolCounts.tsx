/** Counts on the school page. Each one links to the list with the same filter, so they agree. */
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { Skeleton } from '@/components/ui/skeleton';
import { useClassSections } from '@/features/admin/class-sections/queries';
import { useDeliveries } from '@/features/admin/deliveries/queries';
import { useSubscriptions } from '@/features/admin/subscriptions/queries';
import { useUsers } from '@/features/admin/users/queries';
import { PATHS, withParams } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function SchoolCounts({ schoolId, tint }: { schoolId: string; tint: string }) {
  // Only `total` is used, so ask for a single row.
  const all = { page: 1, limit: 1, q: '', schoolId };
  const active = { ...all, status: 'ACTIVE' } as const;
  const teachers = useUsers({ ...active, role: 'teacher' });
  const students = useUsers({ ...active, role: 'student' });
  const classes = useClassSections(all);
  const subscriptions = useSubscriptions(active);
  const deliveries = useDeliveries(active);

  const activeList = (path: string) => withParams(path, { schoolId, status: 'ACTIVE' });
  const counts = [
    {
      label: 'Classes',
      cta: 'View classes',
      query: classes,
      to: withParams(PATHS.admin.classSections, { schoolId }),
      icon: 'classes',
    },
    {
      label: 'Active teachers',
      cta: 'View teachers',
      query: teachers,
      to: activeList(PATHS.admin.teachers),
      icon: 'teachers',
    },
    {
      label: 'Active students',
      cta: 'View students',
      query: students,
      to: activeList(PATHS.admin.students),
      icon: 'students',
    },
    {
      label: 'Active subscriptions',
      cta: 'View subscriptions',
      query: subscriptions,
      to: activeList(PATHS.admin.subscriptions),
      icon: 'subscriptions',
    },
    {
      label: 'Active deliveries',
      cta: 'View deliveries',
      query: deliveries,
      to: activeList(PATHS.admin.deliveries),
      icon: 'deliveries',
    },
  ] as const;

  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      {counts.map(({ label, cta, query, to, icon }) => (
        <li key={label} className="last:col-span-2 xl:last:col-span-1">
          <Link
            to={to}
            className="group relative isolate flex h-full flex-col overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            <span
              aria-hidden="true"
              className={cn(
                'absolute -top-8 -right-8 -z-10 size-28 rounded-full transition-transform duration-300 group-hover:scale-125 motion-reduce:transition-none',
                tint,
              )}
            />
            <PortalIcon name={icon} className="absolute top-4 right-4 size-9 [&_svg]:size-8" />
            {/* Reversed on screen only: a screen reader hears the label before the number. */}
            <span className="mt-auto flex flex-col-reverse gap-1 px-4 pt-14 pb-4 sm:px-5">
              <span className="text-sm font-medium text-neutral-600 group-hover:text-neutral-900">
                {label}
              </span>{' '}
              {query.isError ? (
                <span className="text-sm font-medium text-neutral-900">Not available</span>
              ) : query.data ? (
                <span
                  className={cn(
                    'font-heading text-2xl leading-none font-semibold tabular-nums',
                    query.data.total > 0 ? 'text-neutral-900' : 'text-neutral-400',
                  )}
                >
                  {query.data.total.toLocaleString()}
                </span>
              ) : (
                <Skeleton className="h-8 w-12" />
              )}
            </span>
            {/* Hidden from screen readers: the link is already named by its label and count. */}
            <span
              aria-hidden="true"
              className="flex items-center justify-between gap-1 border-t border-border px-4 py-3 text-xs font-semibold text-primary group-hover:bg-primary-tint sm:px-5 sm:text-sm"
            >
              {cta}
              <ArrowRight
                className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                strokeWidth={1.75}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
