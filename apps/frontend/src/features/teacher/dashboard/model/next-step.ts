/** What the teacher should do next in one delivery. The banner and the delivery cards use it. */
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import type { TeacherDashboardDelivery } from './types';

export interface NextStep {
  note: string;
  action?: { label: string; to: string };
}

export function getNextStep(delivery: TeacherDashboardDelivery): NextStep | null {
  const { deliveryId, ungradedSubmissions } = delivery;
  if (!delivery.subscriptionActive) {
    const waiting =
      ungradedSubmissions > 0 ? ` ${plural(ungradedSubmissions, 'submission')} waiting.` : '';
    return {
      note: `No current subscription. You can't grade or release. Ask your STEAMX admin to renew it.${waiting}`,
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
export function sortByNextStep(deliveries: TeacherDashboardDelivery[]) {
  const rank = (delivery: TeacherDashboardDelivery) => {
    if (!delivery.subscriptionActive) return 2;
    return getNextStep(delivery) ? 0 : 1;
  };
  return [...deliveries].sort((a, b) => rank(a) - rank(b));
}
