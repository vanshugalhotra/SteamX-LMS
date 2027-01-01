import type { IconName } from '@/components/PortalIcon';
import type { AuditActorRole, AuditEvent, AuditTargetType } from '../model/types';

export const AUDIT_LOGS_PAGE_SIZE = 20;

export const EVENT_FILTERS: readonly { value: AuditEvent | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'added', label: 'Added' },
  { value: 'modified', label: 'Modified' },
  { value: 'deleted', label: 'Deleted' },
];

/** Offered above the people in the "Changed by" filter. */
export const ROLE_FILTERS: readonly { value: AuditActorRole | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Changed by anyone' },
  { value: 'admin', label: 'All admins' },
  { value: 'teacher', label: 'All teachers' },
];

export const TARGET_FILTERS: readonly { value: AuditTargetType | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All records' },
  { value: 'user', label: 'Users' },
  { value: 'school', label: 'Schools' },
  { value: 'class_section', label: 'Class sections' },
  { value: 'subscription', label: 'Subscriptions' },
  { value: 'delivery', label: 'Deliveries' },
  { value: 'course', label: 'Courses' },
  { value: 'module', label: 'Modules' },
  { value: 'lesson', label: 'Lessons' },
  { value: 'asset', label: 'Assets' },
  { value: 'assignment_template', label: 'Assignment templates' },
  { value: 'assignment', label: 'Delivery assignments' },
  { value: 'submission', label: 'Grades' },
];

/** One record of each type, with the icon the sidebar uses for it. */
export const TARGETS: Record<AuditTargetType, { label: string; icon: IconName }> = {
  user: { label: 'User', icon: 'students' },
  school: { label: 'School', icon: 'schools' },
  class_section: { label: 'Class section', icon: 'classes' },
  subscription: { label: 'Subscription', icon: 'subscriptions' },
  delivery: { label: 'Delivery', icon: 'deliveries' },
  course: { label: 'Course', icon: 'courses' },
  module: { label: 'Module', icon: 'curriculum' },
  lesson: { label: 'Lesson', icon: 'curriculum' },
  asset: { label: 'Asset', icon: 'assets' },
  assignment_template: { label: 'Assignment template', icon: 'assignments' },
  assignment: { label: 'Delivery assignment', icon: 'assignments' },
  submission: { label: 'Student submission', icon: 'grades' },
};
