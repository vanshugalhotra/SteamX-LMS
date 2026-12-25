/** Counts on the school page. Each one links to the list with the same filter, so they agree. */
import { Link } from 'react-router';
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
    { label: 'Active teachers', query: teachers, to: activeList(PATHS.admin.teachers) },
    { label: 'Active students', query: students, to: activeList(PATHS.admin.students) },
    { label: 'Classes', query: classes, to: withSchool(PATHS.admin.classSections, schoolId) },
    {
      label: 'Active subscriptions',
      query: subscriptions,
      to: activeList(PATHS.admin.subscriptions),
    },
    { label: 'Active deliveries', query: deliveries, to: activeList(PATHS.admin.deliveries) },
  ];

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {counts.map(({ label, query, to }) => (
        <li key={label}>
          <Link
            to={to}
            className="block h-full rounded-lg border border-border bg-white p-4 outline-none transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
          >
            <span className="block text-sm text-neutral-600">{label}</span>{' '}
            <span className="mt-1 block text-2xl font-semibold">
              {query.data?.total.toLocaleString() ?? (query.isError ? 'Not available' : '…')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
