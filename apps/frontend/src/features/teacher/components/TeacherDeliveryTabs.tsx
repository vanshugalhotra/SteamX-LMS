import { NavLink } from 'react-router';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';

export function TeacherDeliveryTabs({ deliveryId }: { deliveryId: string }) {
  const tabs = [
    { label: 'Lessons', to: PATHS.teacher.delivery(deliveryId), end: true },
    { label: 'Students', to: PATHS.teacher.deliveryStudents(deliveryId), end: true },
    { label: 'Assignments', to: PATHS.teacher.deliveryAssignments(deliveryId), end: true },
  ];
  return (
    <nav aria-label="Delivery sections" className="flex gap-1 border-b border-gray-200">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              '-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium outline-none focus-visible:ring-4 focus-visible:ring-ring/40',
              isActive
                ? 'border-coral-700 text-foreground'
                : 'border-transparent text-gray-600 hover:text-foreground',
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
