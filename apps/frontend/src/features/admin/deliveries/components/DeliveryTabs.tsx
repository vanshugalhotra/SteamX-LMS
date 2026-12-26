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
    <nav aria-label="Delivery sections" className="flex gap-1 border-b border-border">
      {tabs.map(({ label, to }) => (
        <NavLink
          key={to}
          to={to}
          state={state}
          className={({ isActive }) =>
            cn(
              '-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring',
              isActive
                ? 'border-primary text-neutral-900'
                : 'border-transparent text-neutral-600 hover:text-neutral-900',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
