import type { ContentStatus } from '@/lib/content-status';

export type CourseStatusTransition = Exclude<ContentStatus, 'DRAFT'>;

const COURSE_STATUS_ACTION_LABELS: Record<CourseStatusTransition, string> = {
  ACTIVE: 'Publish',
  ARCHIVED: 'Archive',
};

const COURSE_STATUS_TRANSITIONS: Record<ContentStatus, readonly CourseStatusTransition[]> = {
  DRAFT: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['ARCHIVED'],
  ARCHIVED: ['ACTIVE'],
};

export function getCourseStatusActionLabel(
  status: CourseStatusTransition,
  currentStatus: ContentStatus,
): string {
  return status === 'ACTIVE' && currentStatus === 'ARCHIVED'
    ? 'Publish again'
    : COURSE_STATUS_ACTION_LABELS[status];
}

export function getCourseStatusConfirmationTitle(
  courseTitle: string,
  status: CourseStatusTransition,
  currentStatus: ContentStatus,
): string {
  return status === 'ACTIVE' && currentStatus === 'ARCHIVED'
    ? `Publish “${courseTitle}” again?`
    : `${COURSE_STATUS_ACTION_LABELS[status]} “${courseTitle}”?`;
}

export function getCourseStatusConfirmationDescription(
  status: CourseStatusTransition,
  currentStatus: ContentStatus,
): string {
  if (status === 'ACTIVE') {
    const description =
      'The course becomes available for new subscriptions and deliveries. This does not publish what is inside. Publish those separately.';
    return currentStatus === 'DRAFT' ? `${description} It can’t go back to Draft.` : description;
  }
  return 'Its published modules and lessons are archived too, and it can no longer be used for new subscriptions or deliveries. Lessons already released stay available. You can publish the course again later, but then its modules and lessons need publishing again as well.';
}

export function getAllowedCourseStatusTransitions(status: ContentStatus): CourseStatusTransition[] {
  return [...COURSE_STATUS_TRANSITIONS[status]];
}
