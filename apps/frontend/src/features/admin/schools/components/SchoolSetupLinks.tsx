import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS, withParams } from '@/lib/paths';
import { cn } from '@/lib/utils';

const STEPS = [
  {
    label: 'Add class section',
    description: 'Students need a class before you can add them.',
    path: PATHS.admin.classSectionNew,
    icon: 'classes',
  },
  {
    label: 'Add teacher',
    description: 'Teachers run the deliveries in this school.',
    path: PATHS.admin.teacherNew,
    icon: 'teachers',
  },
  {
    label: 'Add subscription',
    description: 'Gives the school access to a course.',
    path: PATHS.admin.subscriptionNew,
    icon: 'subscriptions',
  },
] as const;

/** What a new school needs next. Each form opens with the school already chosen. */
export function SchoolSetupLinks({ schoolId, tint }: { schoolId: string; tint: string }) {
  return (
    <ul className="divide-y divide-border">
      {STEPS.map(({ label, description, path, icon }) => (
        <li key={label} className="group relative isolate flex items-center gap-3 py-3.5 last:pb-0">
          <PortalIcon name={icon} className={cn('size-10 rounded-lg', tint)} />
          <div className="min-w-0 flex-1 text-sm">
            <Link
              to={withParams(path, { schoolId })}
              className={cn(
                'font-medium text-neutral-900 group-hover:text-primary',
                stretchedLinkClass,
              )}
            >
              {label}
            </Link>
            <p className="mt-0.5 text-xs text-neutral-600">{description}</p>
          </div>
          <Plus
            className="size-8 shrink-0 rounded-full bg-neutral-100 p-2 text-neutral-700 transition-colors group-hover:bg-primary group-hover:text-white motion-reduce:transition-none"
            strokeWidth={2}
            aria-hidden="true"
          />
        </li>
      ))}
    </ul>
  );
}
