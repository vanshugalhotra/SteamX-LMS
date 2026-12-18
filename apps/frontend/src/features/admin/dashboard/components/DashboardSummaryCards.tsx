import { Link } from 'react-router';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { PATHS } from '@/lib/paths';
import type { AdminDashboardSummary } from '../model/types';

const cards = [
  {
    label: 'Schools with valid subscriptions',
    value: (summary: AdminDashboardSummary) => summary.schoolsWithValidSubscription,
    to: PATHS.admin.schools,
    linkLabel: 'View schools',
    icon: 'schools' satisfies IconName,
    accent: 'border-t-brand-coral',
    iconBackground: 'bg-coral-200',
  },
  {
    label: 'Valid subscriptions',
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
    to: PATHS.admin.teachers,
    linkLabel: 'View teachers',
    icon: 'teachers' satisfies IconName,
    accent: 'border-t-brand-accent',
    iconBackground: 'bg-yellow-200',
  },
  {
    label: 'Active students',
    value: (summary: AdminDashboardSummary) => summary.activeStudents,
    to: PATHS.admin.students,
    linkLabel: 'View students',
    icon: 'students' satisfies IconName,
    accent: 'border-t-brand-tertiary',
    iconBackground: 'bg-magenta-200',
  },
] as const;

export function DashboardSummaryCards({ summary }: { summary: AdminDashboardSummary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, to, linkLabel, icon, accent, iconBackground }) => {
        const count = value(summary);
        return (
          <Link
            key={label}
            to={to}
            aria-label={`${label}: ${String(count)}. ${linkLabel}`}
            className={`group flex min-h-44 flex-col rounded-2xl border border-gray-200 border-t-4 ${accent} bg-white p-5 shadow-sm outline-none transition-[box-shadow,border-color] hover:border-gray-300 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="max-w-44 text-[13px] font-medium leading-snug text-gray-600">
                {label}
              </span>
              <PortalIcon name={icon} className={`size-10 rounded-xl ${iconBackground}`} />
            </div>
            <span className="mt-3 text-3xl font-bold leading-tight tracking-tight text-brand-navy">
              {count.toLocaleString()}
            </span>
            <span className="mt-auto flex items-center gap-1 pt-3 text-xs text-gray-600 transition-colors group-hover:text-brand-navy">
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
