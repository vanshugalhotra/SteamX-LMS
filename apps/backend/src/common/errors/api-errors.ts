/** Shared API error codes and messages used by services, guards, and filters. */
type ErrorDefinition = string | { code?: string; message: string; details?: unknown };

type ErrorCode<Definition, Key extends string> = Definition extends {
  code: infer Code extends string;
}
  ? Code
  : Key;
type DefinedErrors<T extends Record<string, ErrorDefinition>> = {
  [Key in keyof T]: { code: ErrorCode<T[Key], Key & string>; message: string; details?: unknown };
};

function defineErrors<const T extends Record<string, ErrorDefinition>>(definitions: T) {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, definition]) => [
      key,
      typeof definition === 'string'
        ? { code: key, message: definition }
        : { ...definition, code: definition.code ?? key },
    ]),
  ) as DefinedErrors<T>;
}

const notFound = (resource: string, context?: string) =>
  `${resource} not found${context ? ` in ${context}` : ''}`;
const notActive = (resource: string, context?: string) =>
  `${resource} is not active${context ? ` in ${context}` : ''}`;
const alreadyExists = (resource: string, context?: string) =>
  `${resource} already exists${context ? ` for ${context}` : ''}`;

export const API_ERROR = {
  ...defineErrors({
    // General
    VALIDATION_ERROR: 'Validation failed',
    EMPTY_UPDATE: {
      message: 'Validation failed',
      details: [{ field: 'body', errors: ['At least one field must be provided'] }],
    },
    NOT_FOUND: 'Resource not found',
    FORBIDDEN: 'Forbidden',
    CONFLICT: 'Resource already exists',
    RELATED_DATA_CONFLICT: 'Operation conflicts with related data',
    DUPLICATE_REQUEST: 'This request was already processed. Refresh and check the list.',
    RESOURCE_IN_USE: 'Resource has dependent records and cannot be deleted',
    INTERNAL_ERROR: 'Internal server error',
    DATABASE_UNAVAILABLE: 'Database temporarily unavailable',
    DATABASE_QUERY_TIMEOUT: 'Database query timed out',
    STORAGE_UNAVAILABLE: 'File storage temporarily unavailable',
    HTTP_ERROR: 'Request failed',
  }),

  ...defineErrors({
    // Auth
    AUTHENTICATION_FAILED: 'Invalid or expired authentication token',
    PERMISSION_REQUIRED: 'Your account does not have the permission required for this action.',
    PASSWORD_CHANGE_REQUIRED: 'Password change required',
    ORIGIN_NOT_ALLOWED: 'Origin not allowed',
    // Internal; the filter rewrites this to INTERNAL_ERROR on the wire.
    ROLE_CONFIGURATION_ERROR: 'User role is not configured correctly',
    PASSWORD_POLICY: 'Password does not meet policy requirements',
    INVALID_CURRENT_PASSWORD: 'Current password is incorrect',
    PASSWORD_REUSED: 'New password must be different from the current password',
    CANNOT_RESET_OWN_PASSWORD: 'Use change-password to update your own password',
  }),

  ...defineErrors({
    // Schools
    SCHOOL_REQUIRED: 'A school is required',
    SCHOOL_INACTIVE: notActive('School'),
    SCHOOL_CODE_EXISTS: alreadyExists('School code'),
    SCHOOL_FORBIDDEN: 'Only platform staff can create schools.',
    SCHOOL_CONFIRMATION_MISMATCH: 'The supplied school code does not match.',
    SCHOOL_NOT_INACTIVE: 'School must be inactive before it can be purged.',
    SCHOOL_HAS_ACTIVE_SUBSCRIPTION: 'School has a subscription that has not expired.',
    SCHOOL_PURGE_PERMISSION_REQUIRED:
      'The application database role lacks EXECUTE permission for school purge.',
  }),

  ...defineErrors({
    // Users
    STEAMX_ID_UNAVAILABLE: "Couldn't allocate a STEAMX ID. Please try again.",
    // Kept for frontend compatibility; there is no backend throw site.
    STEAMX_ID_NOT_RENAMABLE: 'Platform staff STEAMX IDs cannot be renamed.',
    INVALID_STEAMX_ID: 'STEAMX ID does not match the target school format.',
    STEAMX_ID_TAKEN: alreadyExists('STEAMX ID'),
    EMAIL_TAKEN: 'Email is already used by another user',
    USER_NOT_MANAGEABLE: 'Platform staff accounts cannot be managed here.',
    USER_HAS_HISTORY:
      'User has history (enrollments, activity, assignments or grading) and cannot be deleted; set the user INACTIVE instead',
    FIELD_NOT_APPLICABLE: 'A supplied field does not apply to this user type.',
    CANNOT_DEACTIVATE_SELF: 'You cannot change your own status.',
    CANNOT_DELETE_SELF: 'You cannot delete your own account.',
    LAST_ADMIN_CANNOT_BE_DELETED: 'The last active admin cannot be deleted.',
    LAST_ADMIN_CANNOT_BE_DEACTIVATED: 'The last active admin cannot be deactivated.',
  }),

  ...defineErrors({
    // Class sections
    CLASS_SECTION_EXISTS: alreadyExists('Class section'),
  }),

  ...defineErrors({
    // Assets
    ASSET_NOT_READY: 'Asset does not have a READY file',
    ASSET_TYPE_NOT_SUPPORTED: 'Asset type is not supported.',
    REPLACEMENT_IN_PROGRESS: 'An asset file is already being processed.',
    VIDEO_PLAYBACK_UNAVAILABLE: 'The READY video does not have an HLS playlist.',
  }),

  ...defineErrors({
    // Subscriptions
    SUBSCRIPTION_NOT_FOUND: notFound('Subscription'),
    SUBSCRIPTION_EXPIRED: notActive('Subscription'),
    COURSE_NOT_ACTIVE: notActive('Course'),
    DELIVERY_CAP_BELOW_ACTIVE:
      'Maximum deliveries cannot be below the current active delivery count',
    SUBSCRIPTION_ALREADY_ENDED: 'Subscription has already ended',
    SUBSCRIPTION_OVERLAP:
      'Subscription dates overlap an existing subscription for this school and course',
    SUBSCRIPTION_INVALID_DATE_RANGE: 'End date must be on or after start date',
  }),

  ...defineErrors({
    // Deliveries
    DELIVERY_ALREADY_EXISTS: alreadyExists('Delivery', 'this course, label, and academic year'),
    DELIVERY_LIMIT_REACHED: 'The active delivery limit has been reached',
    DELIVERY_NOT_ACTIVE: notActive('Delivery'),
  }),

  ...defineErrors({
    // Assignment templates
    ASSIGNMENT_BLUEPRINT_INVALID: 'Assignment blueprint cannot be activated',
    ASSIGNMENT_TEMPLATE_ARCHIVED: 'Archived assignment templates are read-only',
    ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED:
      'Assignment templates cannot be created for archived courses',
    ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION:
      'Assignment templates cannot return to DRAFT status',
  }),

  ...defineErrors({
    // Delivery assignments
    ASSIGNMENT_CONTENT_LOCKED: 'Assignment content cannot be edited in its current state',
    ASSIGNMENT_DUE_DATE_REQUIRED: 'A due date is required before publishing an assignment',
    ASSIGNMENT_LESSON_NOT_STUDENT_FACING:
      'An assignment cannot be published with a teacher-only lesson anchor',
    ASSIGNMENT_HAS_SUBMISSIONS: 'Assignments with submissions cannot be deleted',
    ASSIGNMENT_UNPUBLISHED_FROM_DRAFT: 'A draft assignment cannot be unpublished',
    TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY:
      'This assignment template has already been copied to this delivery',
    SUBMISSION_ALREADY_EXISTS: 'A submission already exists and resubmission is disabled',
    SUBMISSION_INVALID: 'Submission answers are invalid',
    SUBMISSION_UPLOAD_NOT_COMPLETE: 'The uploaded file is not available yet. Retry after upload.',
    SUBMISSION_GRADE_INVALID: 'Submission grade is invalid',
    SUBMISSION_CHANGED:
      'The student resubmitted this work. Review the latest submission before grading.',
    ASSIGNMENT_AUTO_GRADED:
      'Multiple-choice assignments are auto-graded and cannot be graded manually',
  }),

  ...defineErrors({
    // Deliveries: enrollment
    STUDENT_NOT_FOUND: notFound('Student', 'the delivery school'),
    STUDENT_NOT_ACTIVE: notActive('Student'),
    ENROLLMENT_NOT_FOUND: notFound('Enrollment'),
    ENROLLMENT_NOT_ACTIVE: 'Completed enrollments cannot be removed',
  }),

  ...defineErrors({
    // Deliveries: teachers
    TEACHER_NOT_ACTIVE: notActive('Teacher'),
    TEACHER_ALREADY_ASSIGNED: alreadyExists('Teacher assignment', 'this delivery'),
    TEACHER_NOT_ASSIGNED: 'The teacher has no active assignment to this delivery',
  }),

  ...defineErrors({
    // Deliveries: release and teaching
    LESSON_NOT_FOUND: notFound('Lesson', 'the delivery course'),
    MODULE_NOT_FOUND: notFound('Module', 'the delivery course'),
    LESSON_NOT_RELEASABLE: 'Lesson is not eligible for release',
    LESSON_NOT_ACTIVE: notActive('Lesson'),
    MODULE_NOT_ACTIVE: notActive('Module'),
  }),

  ...defineErrors({
    // Curriculum
    INVALID_ORDER: 'The supplied IDs must include every item in the parent exactly once',
    // Shared by module (parent = course) and lesson (parent = module) activation.
    PARENT_NOT_ACTIVE: notActive('Parent'),
    INVALID_STATUS_TRANSITION: 'The requested content status transition is not allowed',
    LESSON_ANCHORS_PUBLISHED_ASSIGNMENT:
      'The lesson anchors a published assignment and must keep STUDENT audience',
    INVALID_LESSON_CONTENT: 'Lesson content is invalid',
    VERSION_CONFLICT: 'Lesson content has changed since it was read',
  }),
} as const;

export const HTTP_ERROR_CODES: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
  422: 'UNPROCESSABLE_ENTITY',
  500: 'INTERNAL_ERROR',
};

export function permissionRequiredError(permission: string) {
  return {
    ...API_ERROR.PERMISSION_REQUIRED,
    message: `Your account does not have the required permission '${permission}'. Ask an administrator to grant it to your role.`,
  };
}
