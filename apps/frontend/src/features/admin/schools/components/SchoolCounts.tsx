/** Counts on the school page. Each one links to the list with the same filter, so they agree. */
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { useClassSections } from '@/features/admin/class-sections/queries';
import { useDeliveries } from '@/features/admin/deliveries/queries';
import { useSubscriptions } from '@/features/admin/subscriptions/queries';
import { useUsers } from '@/features/admin/users/queries';
import { PATHS, withSchool } from '@/lib/paths';

export function SchoolCounts({ schoolId }: { schoolId: string }) {
  // Only `total` is used, so ask for a single row.
  const all = { page: 1, limit: 1, q: '', schoolId };
  const active = { ...all, status: 'ACTIVE' } as const;
  const teachers = useUsers({ ...active, role: 'teacher' });
  const students = useUsers({ ...active, role: 'student' });
  const classes = useClassSections(all);
  const subscriptions = useSubscriptions(active);
  const deliveries = useDeliveries(active);

  const activeList = (path: string) => `${withSchool(path, schoolId)}&status=ACTIVE`;
  const counts = [
    {
      label: 'Active teachers',
      query: teachers,
      to: activeList(PATHS.admin.teachers),
      icon: 'teachers',
      tint: 'bg-yellow-100',
    },
    {
      label: 'Active students',
      query: students,
      to: activeList(PATHS.admin.students),
      icon: 'students',
      tint: 'bg-teal-100',
    },
    {
      label: 'Classes',
      query: classes,
      to: withSchool(PATHS.admin.classSections, schoolId),
      icon: 'schools',
      tint: 'bg-coral-100',
    },
    {
      label: 'Active subscriptions',
      query: subscriptions,
      to: activeList(PATHS.admin.subscriptions),
      icon: 'subscriptions',
      tint: 'bg-magenta-100',
    },
    {
      label: 'Active deliveries',
      query: deliveries,
      to: activeList(PATHS.admin.deliveries),
      icon: 'deliveries',
      tint: 'bg-primary-tint',
    },
  ] as const;

  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {counts.map(({ label, query, to, icon, tint }) => (
        <li key={label} className="last:col-span-2 md:last:col-span-1">
          <Link
            to={to}
            className={`group flex h-full flex-col gap-4 rounded-lg border border-transparent p-4 text-neutral-900 outline-none transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${tint}`}
          >
            <PortalIcon name={icon} className="size-10 rounded-lg bg-white" />
            <span className="mt-auto">
              <span className="block text-sm text-neutral-700">{label}</span>{' '}
              {query.isError ? (
                <span className="block text-sm font-medium">Not available</span>
              ) : (
                <span className="block font-heading text-2xl font-semibold">
                  {query.data?.total.toLocaleString() ?? '…'}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
