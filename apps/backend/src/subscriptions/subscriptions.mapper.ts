import { toCourseThumbnail } from '../curriculum/courses/course-thumbnail.mapper.js';
import type {
  NextTerm,
  SubscriptionRecord,
  SubscriptionSummary,
} from './subscriptions.repository.js';
import type { SubscriptionResponseDto } from './dto/subscription-response.dto.js';
import { deriveSubscriptionStatus, SubscriptionStatus } from '../entitlement/subscription-term.js';
import { toDateOnly } from './subscription-rules.js';

/**
 * Shapes a subscription record and its school-course summary into the public response DTO.
 * @param subscription Stored subscription and related display names.
 * @param today Database business date used to derive status.
 * @param summary Pair-level active delivery count.
 * @param nextTerm The pair's following term, or null when this is the latest.
 * @returns The public subscription response.
 */
export function toSubscriptionResponse(
  subscription: SubscriptionRecord,
  today: string,
  summary: Pick<SubscriptionSummary, 'activeDeliveries'>,
  nextTerm: NextTerm | null,
): SubscriptionResponseDto {
  const status = deriveSubscriptionStatus(
    toDateOnly(subscription.startDate),
    toDateOnly(subscription.endDate),
    today,
  );
  return {
    id: subscription.id,
    schoolId: subscription.schoolId,
    courseId: subscription.courseId,
    schoolName: subscription.school.name,
    courseTitle: subscription.course.title,
    courseThumbnail: toCourseThumbnail(subscription.course),
    startDate: toDateOnly(subscription.startDate),
    endDate: toDateOnly(subscription.endDate),
    maxDeliveries: subscription.maxDeliveries,
    createdAt: subscription.createdAt,
    status,
    // The count is the pair's today; next to another term's cap it would read as a broken limit.
    activeDeliveries: status === SubscriptionStatus.ACTIVE ? summary.activeDeliveries : null,
    nextTerm,
  };
}
