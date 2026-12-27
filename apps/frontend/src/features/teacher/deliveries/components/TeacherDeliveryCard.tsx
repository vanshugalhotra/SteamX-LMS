import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { daysBetween, todayInIndia } from '@/features/admin/subscriptions/model/dates';
import { DeliveryCardArtwork } from '@/features/deliveries/components/DeliveryCardArtwork';
import { DeliveryStatusBadge } from '@/features/deliveries/components/DeliveryStatusBadge';
import { DeliveryStudentLessonProgress } from '@/features/deliveries/components/DeliveryStudentLessonProgress';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import type { TeacherDashboardDelivery } from '../../dashboard/model/types';

function describeSubscriptionEnd(endsOn: string) {
  const daysLeft = daysBetween(todayInIndia(), endsOn);
  const when = daysLeft <= 0 ? 'today' : `in ${plural(daysLeft, 'day')}`;
  return `Subscription ends ${when}. Finish grading before then.`;
}

interface TeacherDeliveryCardProps {
  delivery: Delivery;
  /** Grading and lesson numbers. Missing for inactive deliveries, or when they failed to load. */
  summary: TeacherDashboardDelivery | undefined;
}

export function TeacherDeliveryCard({ delivery, summary }: TeacherDeliveryCardProps) {
  const toGrade = summary?.ungradedSubmissions ?? 0;

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-md transition-shadow hover:shadow-lg">
      <Link
        to={PATHS.teacher.delivery(delivery.id)}
        aria-label={`Open ${delivery.displayName}`}
        className="block rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        <DeliveryCardArtwork delivery={delivery} />
        <div className="space-y-3 p-4">
          <h2 className="truncate text-sm font-semibold">{delivery.course.title}</h2>
          <DeliveryStatusBadge
            status={delivery.status}
            subscriptionActive={delivery.subscriptionActive}
          />
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <p className="text-xs text-neutral-600">
          {plural(delivery.activeStudentCount, 'student')}
          {toGrade > 0 && (
            <>
              {' · '}
              <Link
                to={PATHS.teacher.deliveryAssignments(delivery.id)}
                aria-label={`${String(toGrade)} to grade in ${delivery.displayName}`}
                className="font-medium text-primary-dark underline"
              >
                {toGrade.toLocaleString()} to grade
              </Link>
            </>
          )}
        </p>
        {/* Not releasedLessons === 0: students can still open a released lesson that was archived. */}
        {summary?.releaseNudge === 'NOTHING_RELEASED' ? (
          <p className="text-xs font-medium text-warning-ink">
            Nothing released yet. Students see no lessons.
          </p>
        ) : (
          summary && (
            <DeliveryStudentLessonProgress
              released={summary.releasedLessons}
              total={summary.totalLessons}
              compact
            />
          )
        )}
        {summary?.subscriptionEndsOn && (
          <Alert variant="warning">{describeSubscriptionEnd(summary.subscriptionEndsOn)}</Alert>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          <ButtonLink
            to={PATHS.teacher.delivery(delivery.id)}
            size="sm"
            className="flex-1"
            aria-label={`Lessons in ${delivery.displayName}`}
          >
            Lessons
          </ButtonLink>
          <ButtonLink
            to={PATHS.teacher.deliveryStudents(delivery.id)}
            variant="secondary"
            size="sm"
            className="flex-1"
            aria-label={`Students in ${delivery.displayName}`}
          >
            Students
          </ButtonLink>
          <ButtonLink
            to={PATHS.teacher.deliveryAssignments(delivery.id)}
            variant="secondary"
            size="sm"
            className="flex-1"
            aria-label={`Assignments in ${delivery.displayName}`}
          >
            Assignments
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
