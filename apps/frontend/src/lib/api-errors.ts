import { ApiError } from './api-client';

// Mirrors apps/backend/src/common/errors/api-errors.ts (API_ERROR and HTTP_ERROR_CODES).
// TODO: share these codes with the backend (shared package or OpenAPI) so they cannot drift.
export const API_ERROR_CODE = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  PERMISSION_REQUIRED: 'PERMISSION_REQUIRED',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  ORIGIN_NOT_ALLOWED: 'ORIGIN_NOT_ALLOWED',
  CONFLICT: 'CONFLICT',
  SCHOOL_REQUIRED: 'SCHOOL_REQUIRED',
  SCHOOL_INACTIVE: 'SCHOOL_INACTIVE',
  SCHOOL_CODE_EXISTS: 'SCHOOL_CODE_EXISTS',
  SCHOOL_CONFIRMATION_MISMATCH: 'SCHOOL_CONFIRMATION_MISMATCH',
  SCHOOL_NOT_INACTIVE: 'SCHOOL_NOT_INACTIVE',
  SCHOOL_HAS_ACTIVE_SUBSCRIPTION: 'SCHOOL_HAS_ACTIVE_SUBSCRIPTION',
  STEAMX_ID_UNAVAILABLE: 'STEAMX_ID_UNAVAILABLE',
  INVALID_STEAMX_ID: 'INVALID_STEAMX_ID',
  STEAMX_ID_TAKEN: 'STEAMX_ID_TAKEN',
  CLASS_SECTION_EXISTS: 'CLASS_SECTION_EXISTS',
  ROLE_CONFIGURATION_ERROR: 'ROLE_CONFIGURATION_ERROR',
  PASSWORD_POLICY: 'PASSWORD_POLICY',
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  PASSWORD_REUSED: 'PASSWORD_REUSED',
  CANNOT_RESET_OWN_PASSWORD: 'CANNOT_RESET_OWN_PASSWORD',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  HTTP_ERROR: 'HTTP_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  FIELD_NOT_APPLICABLE: 'FIELD_NOT_APPLICABLE',
  CANNOT_DEACTIVATE_SELF: 'CANNOT_DEACTIVATE_SELF',
  USER_NOT_MANAGEABLE: 'USER_NOT_MANAGEABLE',
  RESOURCE_IN_USE: 'RESOURCE_IN_USE',
  INVALID_ORDER: 'INVALID_ORDER',
  PARENT_NOT_ACTIVE: 'PARENT_NOT_ACTIVE',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  LESSON_NOT_FOUND: 'LESSON_NOT_FOUND',
  MODULE_NOT_FOUND: 'MODULE_NOT_FOUND',
  ASSET_NOT_READY: 'ASSET_NOT_READY',
  REPLACEMENT_IN_PROGRESS: 'REPLACEMENT_IN_PROGRESS',
  ASSET_TYPE_NOT_SUPPORTED: 'ASSET_TYPE_NOT_SUPPORTED',
  INVALID_LESSON_CONTENT: 'INVALID_LESSON_CONTENT',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  SUBSCRIPTION_NOT_FOUND: 'SUBSCRIPTION_NOT_FOUND',
  SUBSCRIPTION_EXPIRED: 'SUBSCRIPTION_EXPIRED',
  COURSE_NOT_ACTIVE: 'COURSE_NOT_ACTIVE',
  DELIVERY_CAP_BELOW_ACTIVE: 'DELIVERY_CAP_BELOW_ACTIVE',
  SUBSCRIPTION_ALREADY_ENDED: 'SUBSCRIPTION_ALREADY_ENDED',
  SUBSCRIPTION_OVERLAP: 'SUBSCRIPTION_OVERLAP',
  SUBSCRIPTION_INVALID_DATE_RANGE: 'SUBSCRIPTION_INVALID_DATE_RANGE',
  DELIVERY_ALREADY_EXISTS: 'DELIVERY_ALREADY_EXISTS',
  DELIVERY_LIMIT_REACHED: 'DELIVERY_LIMIT_REACHED',
  DELIVERY_NOT_ACTIVE: 'DELIVERY_NOT_ACTIVE',
  STUDENT_NOT_ACTIVE: 'STUDENT_NOT_ACTIVE',
  STUDENT_NOT_FOUND: 'STUDENT_NOT_FOUND',
  ENROLLMENT_NOT_FOUND: 'ENROLLMENT_NOT_FOUND',
  ENROLLMENT_NOT_ACTIVE: 'ENROLLMENT_NOT_ACTIVE',
  TEACHER_ALREADY_ASSIGNED: 'TEACHER_ALREADY_ASSIGNED',
  ASSIGNMENT_BLUEPRINT_INVALID: 'ASSIGNMENT_BLUEPRINT_INVALID',
  ASSIGNMENT_TEMPLATE_ARCHIVED: 'ASSIGNMENT_TEMPLATE_ARCHIVED',
  ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED: 'ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED',
  ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION: 'ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION',
  ASSIGNMENT_AUTO_GRADED: 'ASSIGNMENT_AUTO_GRADED',
  ASSIGNMENT_CONTENT_LOCKED: 'ASSIGNMENT_CONTENT_LOCKED',
  ASSIGNMENT_DUE_DATE_REQUIRED: 'ASSIGNMENT_DUE_DATE_REQUIRED',
  ASSIGNMENT_LESSON_NOT_STUDENT_FACING: 'ASSIGNMENT_LESSON_NOT_STUDENT_FACING',
  ASSIGNMENT_HAS_SUBMISSIONS: 'ASSIGNMENT_HAS_SUBMISSIONS',
  ASSIGNMENT_UNPUBLISHED_FROM_DRAFT: 'ASSIGNMENT_UNPUBLISHED_FROM_DRAFT',
  TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY: 'TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY',
  DUPLICATE_REQUEST: 'DUPLICATE_REQUEST',
  EMPTY_UPDATE: 'EMPTY_UPDATE',
  SUBMISSION_ALREADY_EXISTS: 'SUBMISSION_ALREADY_EXISTS',
  SUBMISSION_INVALID: 'SUBMISSION_INVALID',
  SUBMISSION_UPLOAD_NOT_COMPLETE: 'SUBMISSION_UPLOAD_NOT_COMPLETE',
  SUBMISSION_GRADE_INVALID: 'SUBMISSION_GRADE_INVALID',
  SUBMISSION_CHANGED: 'SUBMISSION_CHANGED',
  AUTHENTICATION_FAILED: 'AUTHENTICATION_FAILED',
  CANNOT_DELETE_SELF: 'CANNOT_DELETE_SELF',
  DATABASE_QUERY_TIMEOUT: 'DATABASE_QUERY_TIMEOUT',
  DATABASE_UNAVAILABLE: 'DATABASE_UNAVAILABLE',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  LAST_ADMIN_CANNOT_BE_DEACTIVATED: 'LAST_ADMIN_CANNOT_BE_DEACTIVATED',
  LAST_ADMIN_CANNOT_BE_DELETED: 'LAST_ADMIN_CANNOT_BE_DELETED',
  LESSON_ANCHORS_PUBLISHED_ASSIGNMENT: 'LESSON_ANCHORS_PUBLISHED_ASSIGNMENT',
  LESSON_NOT_ACTIVE: 'LESSON_NOT_ACTIVE',
  LESSON_NOT_RELEASABLE: 'LESSON_NOT_RELEASABLE',
  MODULE_NOT_ACTIVE: 'MODULE_NOT_ACTIVE',
  RELATED_DATA_CONFLICT: 'RELATED_DATA_CONFLICT',
  SCHOOL_FORBIDDEN: 'SCHOOL_FORBIDDEN',
  SCHOOL_PURGE_PERMISSION_REQUIRED: 'SCHOOL_PURGE_PERMISSION_REQUIRED',
  STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE',
  TEACHER_NOT_ACTIVE: 'TEACHER_NOT_ACTIVE',
  TEACHER_NOT_ASSIGNED: 'TEACHER_NOT_ASSIGNED',
  UNPROCESSABLE_ENTITY: 'UNPROCESSABLE_ENTITY',
  USER_HAS_HISTORY: 'USER_HAS_HISTORY',
  VIDEO_PLAYBACK_UNAVAILABLE: 'VIDEO_PLAYBACK_UNAVAILABLE',
  // Asset upload codes, defined in the backend's assets module.
  UPLOAD_NOT_COMPLETE: 'UPLOAD_NOT_COMPLETE',
  MIME_NOT_ALLOWED: 'MIME_NOT_ALLOWED',
  FILE_SIZE_INVALID: 'FILE_SIZE_INVALID',
  FILE_TOO_SMALL: 'FILE_TOO_SMALL',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  // Sent by CloudFront, not the backend (infra/lib/edge/api-maintenance.js).
  MAINTENANCE: 'MAINTENANCE',
} as const;

type ApiErrorCode = (typeof API_ERROR_CODE)[keyof typeof API_ERROR_CODE];

/** Default user-facing message per code. Adding a code above forces a message here. */
const DEFAULT_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: 'Please check the highlighted fields and try again.',
  NOT_FOUND:
    "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
  UNAUTHORIZED: 'Your session has expired. Please sign in again.',
  FORBIDDEN: "You don't have access to this.",
  PERMISSION_REQUIRED:
    'Your account is missing the permission required for this action. Ask an administrator to review your access.',
  PASSWORD_CHANGE_REQUIRED: 'You need to change your password before continuing.',
  ORIGIN_NOT_ALLOWED:
    'This app is not allowed to reach the server from here. Please contact support.',
  CONFLICT: 'This conflicts with something that already exists. Refresh and try again.',
  SCHOOL_REQUIRED: 'Please select a school.',
  SCHOOL_INACTIVE: 'This school is inactive. Reactivate it to continue.',
  SCHOOL_CODE_EXISTS: 'This school code is already in use.',
  SCHOOL_CONFIRMATION_MISMATCH: 'The school code did not match. Enter the exact code to continue.',
  SCHOOL_NOT_INACTIVE: 'Deactivate the school first, then try again.',
  SCHOOL_HAS_ACTIVE_SUBSCRIPTION: 'This school still has a current or future subscription.',
  STEAMX_ID_UNAVAILABLE: "We couldn't generate a STEAMX ID. Please try again.",
  INVALID_STEAMX_ID: 'This STEAMX ID does not match the school format.',
  STEAMX_ID_TAKEN: 'This STEAMX ID is already in use.',
  CLASS_SECTION_EXISTS: 'This class section already exists.',
  ROLE_CONFIGURATION_ERROR: 'This account is not set up correctly. Please contact support.',
  PASSWORD_POLICY: 'Password does not meet the policy.',
  INVALID_CURRENT_PASSWORD: 'Your current password is incorrect.',
  PASSWORD_REUSED: 'Your new password must be different from your current password.',
  CANNOT_RESET_OWN_PASSWORD: 'Use change password to update your own password.',
  INTERNAL_ERROR:
    'Something went wrong on our side. Please try again, and contact support if it keeps happening.',
  HTTP_ERROR: 'Something went wrong. Please try again, and contact support if it keeps happening.',
  BAD_REQUEST: 'The request was not valid. Please check your input.',
  PAYLOAD_TOO_LARGE: 'The data you sent is too large.',
  TOO_MANY_REQUESTS: 'Too many attempts. Please wait a minute and try again.',
  FIELD_NOT_APPLICABLE: "This field doesn't apply to this type of user.",
  CANNOT_DEACTIVATE_SELF: "You can't deactivate your own account.",
  USER_NOT_MANAGEABLE: "This account can't be managed here.",
  RESOURCE_IN_USE: 'This item is in use by other records, so it cannot be deleted or changed.',
  INVALID_ORDER: 'The order is not valid. Please refresh and try again.',
  PARENT_NOT_ACTIVE: 'The course or module it belongs to must be published first.',
  INVALID_STATUS_TRANSITION: 'This status change is not allowed.',
  LESSON_NOT_FOUND: "We couldn't find this lesson.",
  MODULE_NOT_FOUND: "We couldn't find this module.",
  ASSET_NOT_READY: 'This asset is not ready to use yet.',
  REPLACEMENT_IN_PROGRESS: 'A new file is already being processed for this asset.',
  ASSET_TYPE_NOT_SUPPORTED: 'This file type is not supported.',
  INVALID_LESSON_CONTENT: 'The lesson content could not be saved. Please review it and try again.',
  VERSION_CONFLICT: 'This lesson changed while you were editing. Refresh and try again.',
  SUBSCRIPTION_NOT_FOUND: "We couldn't find this subscription.",
  SUBSCRIPTION_EXPIRED: "This school's subscription for this course is no longer active.",
  COURSE_NOT_ACTIVE: 'This course is not published. Publish it first, then try again.',
  DELIVERY_CAP_BELOW_ACTIVE: 'The delivery limit cannot be lower than the number already in use.',
  SUBSCRIPTION_ALREADY_ENDED: 'This subscription has already ended.',
  SUBSCRIPTION_OVERLAP: 'These dates overlap another subscription for this school and course.',
  SUBSCRIPTION_INVALID_DATE_RANGE: 'The end date must be on or after the start date.',
  DELIVERY_ALREADY_EXISTS:
    'A delivery with this name already exists for this school, course and year.',
  DELIVERY_LIMIT_REACHED: 'The active delivery limit has been reached.',
  DELIVERY_NOT_ACTIVE: 'This delivery is inactive.',
  STUDENT_NOT_ACTIVE: 'This student is inactive.',
  STUDENT_NOT_FOUND: "We couldn't find this student in the delivery's school.",
  ENROLLMENT_NOT_FOUND: "We couldn't find this enrollment.",
  ENROLLMENT_NOT_ACTIVE: 'Completed enrollments cannot be removed.',
  TEACHER_ALREADY_ASSIGNED: 'This teacher is already assigned to this delivery.',
  ASSIGNMENT_BLUEPRINT_INVALID: "This assignment isn't finished. Complete every question first.",
  ASSIGNMENT_TEMPLATE_ARCHIVED: 'Archived assignments are read-only.',
  ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED: 'Assignments cannot be created for archived courses.',
  ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION: 'This assignment status change is not allowed.',
  ASSIGNMENT_AUTO_GRADED:
    'Multiple-choice assignments are auto-graded and cannot be graded manually.',
  ASSIGNMENT_CONTENT_LOCKED: 'This assignment content is locked and cannot be changed.',
  ASSIGNMENT_DUE_DATE_REQUIRED: 'A due date is required before publishing this assignment.',
  ASSIGNMENT_LESSON_NOT_STUDENT_FACING: "Assignments can't be attached to a teacher-only lesson.",
  ASSIGNMENT_HAS_SUBMISSIONS: 'Assignments with submissions cannot be deleted.',
  ASSIGNMENT_UNPUBLISHED_FROM_DRAFT: 'A draft assignment cannot be unpublished.',
  TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY: 'This template has already been copied to this delivery.',
  DUPLICATE_REQUEST: 'This request was already processed. Refresh the page to see the latest.',
  EMPTY_UPDATE: 'Change at least one field before saving.',
  SUBMISSION_ALREADY_EXISTS:
    'This submission already exists and resubmission is not allowed. Refresh the assignment and try again.',
  SUBMISSION_INVALID: 'Your answers are incomplete or invalid. Check every answer and try again.',
  SUBMISSION_UPLOAD_NOT_COMPLETE:
    'A file upload is not complete yet. Wait for it to finish, or retry the file.',
  SUBMISSION_GRADE_INVALID: 'The grade is invalid. Review the grade and try again.',
  SUBMISSION_CHANGED:
    'The student resubmitted this work. Review the latest answers before grading.',
  // The backend sends this for every rejected session too; the login form overrides it.
  AUTHENTICATION_FAILED: 'Your session has expired. Please sign in again.',
  CANNOT_DELETE_SELF: "You can't delete your own account.",
  DATABASE_QUERY_TIMEOUT: 'The server is taking too long to respond. Please try again in a moment.',
  DATABASE_UNAVAILABLE: 'The service is temporarily unavailable. Please try again in a moment.',
  EMAIL_TAKEN: 'This email is already used by another account.',
  LAST_ADMIN_CANNOT_BE_DEACTIVATED: 'This is the last active admin, so it cannot be deactivated.',
  LAST_ADMIN_CANNOT_BE_DELETED: 'This is the last active admin, so it cannot be deleted.',
  MAINTENANCE: 'STEAMX LMS is under maintenance. Please try again when it is back.',
  LESSON_ANCHORS_PUBLISHED_ASSIGNMENT:
    'A published assignment is attached to this lesson, so it can’t be teachers only. To hide its content now, keep a copy, then clear the lesson and save.',
  LESSON_NOT_ACTIVE: 'This lesson is not active.',
  LESSON_NOT_RELEASABLE: 'This lesson cannot be released yet.',
  MODULE_NOT_ACTIVE: 'This module is not active.',
  RELATED_DATA_CONFLICT: 'This change conflicts with related records. Review them and try again.',
  SCHOOL_FORBIDDEN: 'Only platform staff can create schools.',
  SCHOOL_PURGE_PERMISSION_REQUIRED:
    "The server isn't permitted to permanently delete school data. Please contact support.",
  STORAGE_UNAVAILABLE: 'File storage is temporarily unavailable. Please try again in a moment.',
  TEACHER_NOT_ACTIVE: 'This teacher is inactive.',
  TEACHER_NOT_ASSIGNED: 'This teacher is not assigned to this delivery.',
  UNPROCESSABLE_ENTITY: 'We could not process that. Please check your input and try again.',
  USER_HAS_HISTORY:
    'This user has activity history and cannot be deleted. Deactivate them instead.',
  VIDEO_PLAYBACK_UNAVAILABLE: 'This video is not ready to play yet. Please try again later.',
  UPLOAD_NOT_COMPLETE: 'The uploaded file is not available yet. Wait a moment and try again.',
  MIME_NOT_ALLOWED: 'This file type is not allowed for this asset.',
  FILE_SIZE_INVALID: 'The file size is not valid. Choose the file again.',
  FILE_TOO_SMALL: 'This file is empty or too small. Choose another file.',
  FILE_TOO_LARGE: 'This file is larger than the allowed size. Choose a smaller file.',
};

// Mirrors PASSWORD_POLICY_VIOLATION in apps/backend/src/common/validators/password-policy.ts.
const PASSWORD_POLICY_MESSAGES: Record<string, string> = {
  PASSWORD_LENGTH: 'Password must be between 8 and 100 characters.',
  PASSWORD_WHITESPACE: 'Password must not start or end with spaces.',
  PASSWORD_LOWERCASE: 'Password must contain a lowercase letter.',
  PASSWORD_UPPERCASE: 'Password must contain an uppercase letter.',
  PASSWORD_NUMBER: 'Password must contain a number.',
  PASSWORD_SPECIAL: 'Password must contain a special character.',
  PASSWORD_COMMON: 'Password is too common.',
  PASSWORD_CONTAINS_STEAMX_ID: 'Password must not contain your STEAMX ID.',
};

/** Used when the code is missing or unknown. */
const STATUS_MESSAGES: Partial<Record<number, string>> = {
  400: DEFAULT_MESSAGES.BAD_REQUEST,
  401: DEFAULT_MESSAGES.UNAUTHORIZED,
  403: DEFAULT_MESSAGES.FORBIDDEN,
  404: DEFAULT_MESSAGES.NOT_FOUND,
  408: 'The request took too long. Please try again.',
  409: DEFAULT_MESSAGES.CONFLICT,
  413: DEFAULT_MESSAGES.PAYLOAD_TOO_LARGE,
  422: DEFAULT_MESSAGES.UNPROCESSABLE_ENTITY,
  429: DEFAULT_MESSAGES.TOO_MANY_REQUESTS,
  500: DEFAULT_MESSAGES.INTERNAL_ERROR,
  502: 'The service is temporarily unavailable. Please try again in a moment.',
  503: 'The service is temporarily unavailable. Please try again in a moment.',
  504: 'The server is taking too long to respond. Please try again in a moment.',
};

export const NETWORK_MESSAGE =
  "We can't reach the server. Check your internet connection and try again.";
const GENERIC_MESSAGE =
  'Something went wrong. Please try again, and contact support if it keeps happening.';

/** Per-feature wording for specific codes, e.g. UNAUTHORIZED on the login form. */
export type ErrorOverrides = Partial<Record<ApiErrorCode, string>>;

function isKnownCode(code: string | undefined): code is ApiErrorCode {
  return code !== undefined && Object.hasOwn(DEFAULT_MESSAGES, code);
}

export function hasErrorCode(error: unknown, code: ApiErrorCode): boolean {
  return error instanceof ApiError && error.code === code;
}

/** True only for a 404 response. Unlike isNotFoundError, a 400 does not count. */
export function isStatus404(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/**
 * The error to show in place of a page, or null. A failed reload keeps the data next to its error,
 * so the page and anything typed on it stay, unless the record itself is gone.
 */
export function getLoadError(query: { data: unknown; error: unknown }): unknown {
  return query.data === undefined || isStatus404(query.error) ? query.error : null;
}

/** True when a record page's id matches no record. A malformed id is rejected with 400. */
export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

export function getRateLimitMessage(error: ApiError): string {
  const seconds = error.retryAfterSeconds;
  if (seconds === undefined) return 'Too many requests. Please try again later.';
  return `Too many requests. Please wait ${String(seconds)} ${
    seconds === 1 ? 'second' : 'seconds'
  } and try again.`;
}

/** One readable message for any error. Never returns a raw code. */
export function getErrorMessage(error: unknown, overrides: ErrorOverrides = {}): string {
  if (!(error instanceof ApiError)) return GENERIC_MESSAGE;
  if (error.status === 0) return NETWORK_MESSAGE;
  if (error.status === 429) return getRateLimitMessage(error);
  if (isKnownCode(error.code)) return overrides[error.code] ?? DEFAULT_MESSAGES[error.code];
  return STATUS_MESSAGES[error.status] ?? GENERIC_MESSAGE;
}

/** Like getErrorMessage, but PASSWORD_POLICY expands to one message per violated rule. */
export function getErrorMessages(error: unknown, overrides: ErrorOverrides = {}): string[] {
  if (hasErrorCode(error, API_ERROR_CODE.PASSWORD_POLICY) && error instanceof ApiError) {
    const details: unknown = error.details;
    const codes = Array.isArray(details)
      ? (details as unknown[]).filter((d): d is string => typeof d === 'string')
      : [];
    const fallback = overrides.PASSWORD_POLICY ?? DEFAULT_MESSAGES.PASSWORD_POLICY;
    if (codes.length === 0) return [fallback];
    return [...new Set(codes.map((code) => PASSWORD_POLICY_MESSAGES[code] ?? fallback))];
  }
  return [getErrorMessage(error, overrides)];
}

/** VALIDATION_ERROR `details` ([{ field, errors[] }]) as field -> first message. */
export function getFieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!hasErrorCode(error, API_ERROR_CODE.VALIDATION_ERROR) || !(error instanceof ApiError)) {
    return result;
  }
  const details: unknown = error.details;
  if (!Array.isArray(details)) return result;

  for (const entry of details as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { field, errors } = entry as { field?: unknown; errors?: unknown };
    if (typeof field !== 'string' || !Array.isArray(errors)) continue;
    const first: unknown = errors[0];
    if (typeof first === 'string') result[field] = first;
  }
  return result;
}

export type ErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'validation'
  | 'conflict'
  | 'rate-limited'
  | 'network'
  | 'server'
  | 'unknown';

/**
 * How the UI should behave for an error (by status). Screens use the kind to pick placement
 * and behavior; they never write their own wording.
 */
export function getErrorKind(error: unknown): ErrorKind {
  if (!(error instanceof ApiError)) return 'unknown';
  if (error.status === 0) return 'network';
  if (error.status === 429) return 'rate-limited';
  if (error.status === 401) return 'unauthorized';
  if (error.status === 403) return 'forbidden';
  if (error.status === 404) return 'not-found';
  if (error.status === 400 || error.status === 422) return 'validation';
  if (error.status === 409) return 'conflict';
  if (error.status >= 500 || error.status === 408) return 'server';
  return 'unknown';
}

/** False when retrying cannot help (not found, no access, signed out). */
export function isRetryable(error: unknown): boolean {
  const kind = getErrorKind(error);
  return kind !== 'not-found' && kind !== 'forbidden' && kind !== 'unauthorized';
}

/** Unexpected = we do not know the cause (5xx or unknown). Only these show a requestId. */
export function isUnexpectedError(error: unknown): boolean {
  const kind = getErrorKind(error);
  return kind === 'server' || kind === 'unknown';
}

/** The requestId to quote to support. Undefined for expected errors. */
export function getSupportRequestId(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || !isUnexpectedError(error)) return undefined;
  return error.requestId === '' ? undefined : error.requestId;
}

/** getErrorMessage plus "(Reference: id)" for unexpected errors, for errors kept as plain text. */
export function getErrorMessageWithRef(error: unknown, overrides: ErrorOverrides = {}): string {
  const message = getErrorMessage(error, overrides);
  const requestId = getSupportRequestId(error);
  return requestId ? `${message} (Reference: ${requestId})` : message;
}
