import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { PortalIcon } from '@/components/PortalIcon';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { PATHS, withParams } from '@/lib/paths';

const STEPS = [
  {
    label: 'Add class section',
    description: 'Students need a class before you can add them.',
    path: PATHS.admin.classSectionNew,
    icon: 'schools',
    tint: 'bg-coral-100',
  },
  {
    label: 'Add teacher',
    description: 'Teachers run the deliveries in this school.',
    path: PATHS.admin.teacherNew,
    icon: 'teachers',
    tint: 'bg-yellow-100',
  },
  {
    label: 'Add subscription',
    description: 'Gives the school access to a course.',
    path: PATHS.admin.subscriptionNew,
    icon: 'subscriptions',
    tint: 'bg-magenta-100',
  },
] as const;

/** What a new school needs next. Each form opens with the school already chosen. */
export function SchoolSetupLinks({ schoolId }: { schoolId: string }) {
  return (
    <ul className="space-y-2">
      {STEPS.map(({ label, description, path, icon, tint }) => (
        <li
          key={label}
          className="group relative isolate flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:border-neutral-400 hover:bg-neutral-50 motion-reduce:transition-none"
        >
          <PortalIcon name={icon} className={`size-10 rounded-lg ${tint}`} />
          <div className="min-w-0 flex-1 text-sm">
            <Link
              to={withParams(path, { schoolId })}
              className={`font-medium text-neutral-900 ${stretchedLinkClass}`}
            >
              {label}
            </Link>
            <p className="text-neutral-600">{description}</p>
          </div>
          <ArrowRight
            className="size-4 shrink-0 text-neutral-500 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </li>
      ))}
    </ul>
  );
}
