import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { PATHS } from '@/lib/paths';
import type { TeacherDashboardDelivery } from '../model/types';
import { DashboardEmptyState, DashboardPanel } from './DashboardPanel';
import { formatDayMonthYear } from '@/lib/date-helper';

function DeliveryCard({ delivery }: { delivery: TeacherDashboardDelivery }) {
  const nudge =
    delivery.releaseNudge === 'RUNNING_OUT'
      ? 'Most released lesson work is complete, and additional lessons remain.'
      : delivery.releaseNudge === 'NOTHING_RELEASED'
        ? 'No lessons have been released for enrolled students yet.'
        : null;

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-1 flex-col gap-5 p-5">
        <div className="min-w-0">
          <Link
            to={PATHS.teacher.delivery(delivery.deliveryId)}
            className="rounded-sm text-[15px] font-semibold text-brand-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
          >
            {delivery.courseTitle}
          </Link>
          <p className="mt-1 text-xs text-gray-600">
            {delivery.label} · {delivery.academicYear}
          </p>
          {!delivery.subscriptionActive && (
            <p className="mt-2">
              <Badge variant="warning">No current subscription</Badge>
            </p>
          )}
          {delivery.subscriptionEndsOn && (
            <p className="mt-2 inline-flex rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-brand-navy">
              Subscription ending soon · {formatDayMonthYear(delivery.subscriptionEndsOn)}
            </p>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2 text-xs text-gray-600">
            <span>Average lesson progress</span>
            <span className="font-semibold text-brand-navy">
              {delivery.averageProgressPercent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Average lesson progress for ${delivery.courseTitle}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={delivery.averageProgressPercent}
            className="h-2 overflow-hidden rounded-full bg-gray-100"
          >
            <div
              className="h-full rounded-full bg-teal-500"
              style={{ width: `${String(delivery.averageProgressPercent)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-gray-600">
            {delivery.releasedLessons} of {delivery.totalLessons} lessons released
          </p>
        </div>

        <dl className="flex gap-7">
          <div>
            <dt className="text-xs text-gray-600">Active enrollments</dt>
            <dd className="text-xl font-bold tracking-tight text-brand-navy">
              {delivery.enrolledStudents.toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-600">Lessons released</dt>
            <dd className="text-xl font-bold tracking-tight text-brand-navy">
              {delivery.releasedLessons}/{delivery.totalLessons}
            </dd>
          </div>
        </dl>

        {nudge && (
          <p className="rounded-lg border-l-4 border-yellow-400 bg-yellow-50 px-3 py-2 text-xs leading-relaxed text-gray-700">
            {nudge}
          </p>
        )}
      </div>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3 ${
          delivery.ungradedSubmissions > 0
            ? 'border-coral-200 bg-coral-50'
            : 'border-gray-200 bg-gray-50'
        }`}
      >
        <div>
          <p className="text-sm font-semibold text-brand-navy">
            {delivery.ungradedSubmissions === 0
              ? 'No submissions awaiting grading'
              : `${delivery.ungradedSubmissions.toLocaleString()} ${
                  delivery.ungradedSubmissions === 1 ? 'submission' : 'submissions'
                } to grade`}
          </p>
          <p className="text-xs text-gray-600">
            {delivery.ungradedSubmissions === 0 ? 'No ungraded work reported' : 'Awaiting review'}
          </p>
        </div>
        <Link
          to={
            delivery.ungradedSubmissions > 0
              ? PATHS.teacher.deliveryAssignments(delivery.deliveryId)
              : PATHS.teacher.delivery(delivery.deliveryId)
          }
          className="inline-flex min-h-9 items-center rounded-lg bg-coral-500 px-4 text-sm font-semibold text-brand-navy outline-none hover:bg-coral-600 focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          {delivery.ungradedSubmissions > 0 ? 'Review assignments' : 'View delivery'}
          <span aria-hidden="true" className="ml-2">
            →
          </span>
        </Link>
      </div>
    </article>
  );
}

export function TeacherDashboardDeliveries({
  deliveries,
}: {
  deliveries: TeacherDashboardDelivery[];
}) {
  return (
    <DashboardPanel
      title="My deliveries"
      titleId="teacher-dashboard-deliveries-title"
      note={`${deliveries.length.toLocaleString()} active ${
        deliveries.length === 1 ? 'delivery' : 'deliveries'
      }`}
    >
      {deliveries.length === 0 ? (
        <DashboardEmptyState
          title="No active deliveries yet"
          description="Deliveries assigned to you will appear here with their enrollment and lesson progress."
        />
      ) : (
        <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-2">
          {deliveries.map((delivery) => (
            <DeliveryCard key={delivery.deliveryId} delivery={delivery} />
          ))}
        </div>
      )}
    </DashboardPanel>
  );
}
