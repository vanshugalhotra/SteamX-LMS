/**
 * Every action the audit log records, named target.what-happened. Only changes made by admins and
 * teachers belong here: no reads, logins or student work.
 */
export const AUDIT_ACTIONS = [
  'user.created',
  'user.updated',
  'user.status_changed',
  'user.steamx_id_changed',
  'user.password_reset',
  'user.deleted',
  'school.created',
  'school.updated',
  'school.status_changed',
  'school.purged',
  'school.deleted',
  'class_section.created',
  'class_section.updated',
  'class_section.deleted',
  'subscription.granted',
  'subscription.updated',
  'subscription.renewed',
  'subscription.revoked',
  'delivery.created',
  'delivery.label_changed',
  'delivery.status_changed',
  'delivery.deleted',
  'delivery.teacher_assigned',
  'delivery.teacher_removed',
  'delivery.students_enrolled',
  'delivery.student_removed',
  'delivery.lesson_released',
  'delivery.lesson_unreleased',
  'delivery.module_released',
  'delivery.lesson_taught',
  'delivery.lesson_untaught',
  'course.created',
  'course.updated',
  'course.status_changed',
  'course.deleted',
  'module.created',
  'module.updated',
  'module.status_changed',
  'module.deleted',
  'lesson.created',
  'lesson.copied',
  'lesson.updated',
  'lesson.status_changed',
  'lesson.content_saved',
  'lesson.deleted',
  'asset.file_uploaded',
  'asset.renamed',
  'asset.status_changed',
  'asset.deleted',
  'assignment_template.created',
  'assignment_template.updated',
  'assignment_template.status_changed',
  'assignment_template.deleted',
  'assignment.created',
  'assignment.updated',
  'assignment.published',
  'assignment.unpublished',
  'assignment.deleted',
  'submission.graded',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

type TargetTypeOf<Action> = Action extends `${infer Target}.${string}` ? Target : never;
export type AuditTargetType = TargetTypeOf<AuditAction>;

export function auditTargetType(action: AuditAction): AuditTargetType {
  return action.split('.')[0] as AuditTargetType;
}

export const AUDIT_TARGET_TYPES = [...new Set(AUDIT_ACTIONS.map(auditTargetType))];
