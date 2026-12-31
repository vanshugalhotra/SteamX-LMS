import { NavLink } from 'react-router';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function DeliveryTabs({
  deliveryId,
  state,
}: {
  deliveryId: string;
  /** Kept while switching tabs, so the back link still opens the same list view. */
  state: unknown;
}) {
  const tabs = [
    { label: 'Teachers', to: PATHS.admin.deliveryTeachers(deliveryId) },
    { label: 'Students', to: PATHS.admin.deliveryStudents(deliveryId) },
  ];
  return (
    <nav aria-label="Delivery sections" className="flex gap-6 border-b border-neutral-200">
      {tabs.map(({ label, to }) => (
        <NavLink
          key={to}
          to={to}
          state={state}
          className={({ isActive }) =>
            cn(
              // The same look as the status tabs of a list. The clear top border keeps the text in the middle.
              'flex h-11 items-center border-y-3 border-transparent px-0.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
              isActive
                ? 'border-b-primary text-primary-dark'
                : 'text-neutral-600 hover:border-b-neutral-300 hover:text-neutral-900',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
