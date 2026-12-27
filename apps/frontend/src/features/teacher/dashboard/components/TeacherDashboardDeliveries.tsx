/** One short row per delivery with its next step. The My deliveries page has the full cards. */
import { Link } from 'react-router';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { describeSubscriptionEnd } from '../../deliveries/subscription-end';
import type { TeacherDashboardDelivery } from '../model/types';
import { DashboardPanel, DashboardPanelFooter, dashboardTextLinkClass } from './DashboardPanel';

const MAX_ROWS = 8;

interface NextStep {
  note: string;
  action?: { label: string; to: string };
}

function getNextStep(delivery: TeacherDashboardDelivery): NextStep | null {
  const { deliveryId, ungradedSubmissions } = delivery;
  if (!delivery.subscriptionActive) {
    const waiting =
      ungradedSubmissions > 0 ? ` ${plural(ungradedSubmissions, 'submission')} waiting.` : '';
    return {
      note: `No current subscription. You can't grade or release. Ask your SteamX admin to renew it.${waiting}`,
    };
  }
  if (delivery.enrolledStudents === 0) {
    return {
      note: 'No students yet.',
      action: { label: 'Add students', to: PATHS.teacher.deliveryStudents(deliveryId) },
    };
  }
  if (delivery.releaseNudge === null) return null;
  return {
    note:
      delivery.releaseNudge === 'NOTHING_RELEASED'
        ? 'Nothing released yet. Students see no lessons.'
        : 'Students have almost finished. Release the next lesson.',
    action: { label: 'Release lessons', to: PATHS.teacher.delivery(deliveryId) },
  };
}

/** Something to do first, then the rest, then the ones the teacher can't work in. */
function rank(delivery: TeacherDashboardDelivery) {
  if (!delivery.subscriptionActive) return 2;
  return getNextStep(delivery) ? 0 : 1;
}

function DeliveryRow({ delivery }: { delivery: TeacherDashboardDelivery }) {
  const { deliveryId, label, courseTitle, subscriptionEndsOn } = delivery;
  const nextStep = getNextStep(delivery);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1 basis-64 space-y-1">
        <Link to={PATHS.teacher.delivery(deliveryId)} className={dashboardTextLinkClass}>
          {label}
        </Link>
        <p className="text-xs text-gray-600">
          {courseTitle} · {delivery.academicYear}
        </p>
        <p className="text-xs text-gray-600">
          {plural(delivery.enrolledStudents, 'student')} · {delivery.releasedLessons} of{' '}
          {plural(delivery.totalLessons, 'lesson')} released · {delivery.averageProgressPercent}%
          average progress
        </p>
        {nextStep && <p className="text-xs font-medium text-warning-ink">{nextStep.note}</p>}
        {subscriptionEndsOn && (
          <p className="text-xs font-medium text-warning-ink">
            {describeSubscriptionEnd(subscriptionEndsOn)}
          </p>
        )}
      </div>
      {nextStep?.action && (
        <ButtonLink
          to={nextStep.action.to}
          variant="secondary"
          size="sm"
          aria-label={`${nextStep.action.label} in ${label}, ${courseTitle}`}
        >
          {nextStep.action.label}
        </ButtonLink>
      )}
    </li>
  );
}

export function TeacherDashboardDeliveries({
  deliveries,
}: {
  deliveries: TeacherDashboardDelivery[];
}) {
  const rows = [...deliveries].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_ROWS);
  return (
    <DashboardPanel
      title="My deliveries"
      titleId="teacher-dashboard-deliveries-title"
      note={`${deliveries.length.toLocaleString()} active`}
    >
      <ul className="divide-y divide-gray-200">
        {rows.map((delivery) => (
          <DeliveryRow key={delivery.deliveryId} delivery={delivery} />
        ))}
      </ul>
      <DashboardPanelFooter>
        <Link to={PATHS.teacher.deliveries} className={dashboardTextLinkClass}>
          All deliveries
        </Link>
      </DashboardPanelFooter>
    </DashboardPanel>
  );
}
