import { Link } from 'react-router';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PATHS } from '@/lib/paths';
import type { AdminDashboardSummary } from '../model/types';

const cards = [
  {
    label: 'Schools with active subscriptions',
    value: (summary: AdminDashboardSummary) => summary.schoolsWithValidSubscription,
    to: `${PATHS.admin.schools}?status=ACTIVE`,
    linkLabel: 'View schools',
    icon: 'schools' satisfies IconName,
    accent: 'border-t-brand-coral',
    iconBackground: 'bg-coral-200',
  },
  {
    label: 'Active subscriptions',
    value: (summary: AdminDashboardSummary) => summary.validSubscriptions,
    to: PATHS.admin.subscriptions,
    linkLabel: 'View subscriptions',
    icon: 'subscriptions' satisfies IconName,
    accent: 'border-t-brand-secondary',
    iconBackground: 'bg-teal-200',
  },
  {
    label: 'Active teachers',
    value: (summary: AdminDashboardSummary) => summary.activeTeachers,
    to: `${PATHS.admin.teachers}?status=ACTIVE`,
    linkLabel: 'View teachers',
    icon: 'teachers' satisfies IconName,
    accent: 'border-t-brand-accent',
    iconBackground: 'bg-yellow-200',
  },
  {
    label: 'Active students',
    value: (summary: AdminDashboardSummary) => summary.activeStudents,
    to: `${PATHS.admin.students}?status=ACTIVE`,
    linkLabel: 'View students',
    icon: 'students' satisfies IconName,
    accent: 'border-t-brand-tertiary',
    iconBackground: 'bg-magenta-200',
  },
] as const;

export function DashboardSummaryCards({ summary }: { summary: AdminDashboardSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {cards.map(({ label, value, to, linkLabel, icon, accent, iconBackground }) => {
        const count = value(summary);
        return (
          <Link
            key={label}
            to={to}
            aria-label={`${label}: ${String(count)}. ${linkLabel}`}
            className={`group flex flex-col rounded-2xl border border-gray-200 border-t-4 ${accent} bg-white p-3 shadow-sm sm:min-h-44 sm:p-5 outline-none transition-[box-shadow,border-color] hover:border-gray-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="max-w-44 text-[13px] font-medium leading-snug text-gray-600">
                {label}
              </span>
              <PortalIcon
                name={icon}
                className={`size-10 rounded-xl max-sm:hidden ${iconBackground}`}
              />
            </div>
            <span className="mt-1 text-2xl font-bold leading-tight tracking-tight text-brand-navy sm:mt-3 sm:text-3xl">
              {count.toLocaleString()}
            </span>
            <span className="mt-auto flex items-center gap-1 pt-3 text-xs max-sm:hidden text-gray-600 transition-colors group-hover:text-brand-navy">
              {linkLabel}
              <span
                aria-hidden="true"
                className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
              >
                →
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
