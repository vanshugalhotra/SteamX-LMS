/** Defines the permission keys and role keys used by route policy and the permission guard. */
export const PERMISSION = {
  USER_MANAGE_ADMIN: 'user.manage.admin',
  USER_PASSWORD_RESET: 'user.password.reset',
  USER_READ: 'user.read',
  USER_CREATE_TEACHER: 'user.create.teacher',
  USER_CREATE_STUDENT: 'user.create.student',
  USER_STEAMX_ID_UPDATE: 'user.steamx-id.update',
  USER_UPDATE: 'user.update',
  USER_DEACTIVATE: 'user.deactivate',
  SCHOOL_READ: 'school.read',
  SCHOOL_MANAGE: 'school.manage',
  SCHOOL_PURGE: 'school.purge',
  CURRICULUM_READ: 'curriculum.read',
  CURRICULUM_WRITE: 'curriculum.write',
  ASSET_READ: 'asset.read',
  ASSET_WRITE: 'asset.write',
  CLASSSECTION_READ: 'classsection.read',
  CLASSSECTION_MANAGE: 'classsection.manage',
  SUBSCRIPTION_MANAGE: 'subscription.manage',
  DELIVERY_READ: 'delivery.read',
  DELIVERY_MANAGE: 'delivery.manage',
  ENROLLMENT_MANAGE: 'enrollment.manage',
  RELEASE_MANAGE: 'release.manage',
  ASSIGNMENT_MANAGE: 'assignment.manage',
  ASSIGNMENT_TEMPLATE_MANAGE: 'assignment.template.manage',
  ASSIGNMENT_TEMPLATE_READ: 'assignment.template.read',
  LEARNING_READ: 'learning.read',
  LESSON_COMPLETE: 'lesson.complete',
  SUBMISSION_SUBMIT: 'submission.submit',
  SUBMISSION_GRADE: 'submission.grade',
  AUDIT_READ: 'audit.read',
  DASHBOARD_ADMIN: 'dashboard.admin',
  DASHBOARD_TEACHER: 'dashboard.teacher',
  DASHBOARD_STUDENT: 'dashboard.student',
} as const;

export type PermissionKey = (typeof PERMISSION)[keyof typeof PERMISSION];

export const USER_ROLE_KEY = {
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
} as const;

export type UserRoleKey = (typeof USER_ROLE_KEY)[keyof typeof USER_ROLE_KEY];
