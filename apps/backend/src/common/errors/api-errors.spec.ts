import { readFileSync } from 'node:fs';
import { API_ERROR, HTTP_ERROR_CODES } from './api-errors.js';

describe('API_ERROR', () => {
  it('pins the sorted wire-code list', () => {
    expect(
      Object.values(API_ERROR)
        .map(({ code }) => code)
        .sort((left, right) => left.localeCompare(right)),
    ).toEqual([
      'ASSET_NOT_READY',
      'ASSET_TYPE_NOT_SUPPORTED',
      'ASSIGNMENT_AUTO_GRADED',
      'ASSIGNMENT_BLUEPRINT_INVALID',
      'ASSIGNMENT_CONTENT_LOCKED',
      'ASSIGNMENT_DUE_DATE_REQUIRED',
      'ASSIGNMENT_HAS_SUBMISSIONS',
      'ASSIGNMENT_LESSON_NOT_STUDENT_FACING',
      'ASSIGNMENT_TEMPLATE_ARCHIVED',
      'ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED',
      'ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION',
      'ASSIGNMENT_UNPUBLISHED_FROM_DRAFT',
      'AUTHENTICATION_FAILED',
      'CANNOT_DEACTIVATE_SELF',
      'CANNOT_DELETE_SELF',
      'CANNOT_RESET_OWN_PASSWORD',
      'CLASS_SECTION_EXISTS',
      'CONFLICT',
      'COURSE_NOT_ACTIVE',
      'DATABASE_QUERY_TIMEOUT',
      'DATABASE_UNAVAILABLE',
      'DELIVERY_ALREADY_EXISTS',
      'DELIVERY_CAP_BELOW_ACTIVE',
      'DELIVERY_LIMIT_REACHED',
      'DELIVERY_NOT_ACTIVE',
      'DUPLICATE_REQUEST',
      'EMAIL_TAKEN',
      'EMPTY_UPDATE',
      'ENROLLMENT_NOT_ACTIVE',
      'ENROLLMENT_NOT_FOUND',
      'FIELD_NOT_APPLICABLE',
      'FORBIDDEN',
      'HTTP_ERROR',
      'INTERNAL_ERROR',
      'INVALID_CURRENT_PASSWORD',
      'INVALID_LESSON_CONTENT',
      'INVALID_ORDER',
      'INVALID_STATUS_TRANSITION',
      'INVALID_STEAMX_ID',
      'LAST_ADMIN_CANNOT_BE_DEACTIVATED',
      'LAST_ADMIN_CANNOT_BE_DELETED',
      'LESSON_ANCHORS_PUBLISHED_ASSIGNMENT',
      'LESSON_NOT_ACTIVE',
      'LESSON_NOT_FOUND',
      'LESSON_NOT_RELEASABLE',
      'MODULE_NOT_ACTIVE',
      'MODULE_NOT_FOUND',
      'NOT_FOUND',
      'ORIGIN_NOT_ALLOWED',
      'PARENT_NOT_ACTIVE',
      'PASSWORD_CHANGE_REQUIRED',
      'PASSWORD_POLICY',
      'PASSWORD_REUSED',
      'PERMISSION_REQUIRED',
      'RELATED_DATA_CONFLICT',
      'REPLACEMENT_IN_PROGRESS',
      'RESOURCE_IN_USE',
      'ROLE_CONFIGURATION_ERROR',
      'SCHOOL_CODE_EXISTS',
      'SCHOOL_CONFIRMATION_MISMATCH',
      'SCHOOL_FORBIDDEN',
      'SCHOOL_HAS_ACTIVE_SUBSCRIPTION',
      'SCHOOL_INACTIVE',
      'SCHOOL_NOT_INACTIVE',
      'SCHOOL_PURGE_PERMISSION_REQUIRED',
      'SCHOOL_REQUIRED',
      'STEAMX_ID_NOT_RENAMABLE',
      'STEAMX_ID_TAKEN',
      'STEAMX_ID_UNAVAILABLE',
      'STORAGE_UNAVAILABLE',
      'STUDENT_NOT_ACTIVE',
      'STUDENT_NOT_FOUND',
      'SUBMISSION_ALREADY_EXISTS',
      'SUBMISSION_CHANGED',
      'SUBMISSION_GRADE_INVALID',
      'SUBMISSION_INVALID',
      'SUBMISSION_UPLOAD_NOT_COMPLETE',
      'SUBSCRIPTION_ALREADY_ENDED',
      'SUBSCRIPTION_EXPIRED',
      'SUBSCRIPTION_INVALID_DATE_RANGE',
      'SUBSCRIPTION_NOT_FOUND',
      'SUBSCRIPTION_OVERLAP',
      'TEACHER_ALREADY_ASSIGNED',
      'TEACHER_NOT_ACTIVE',
      'TEACHER_NOT_ASSIGNED',
      'TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY',
      'USER_HAS_HISTORY',
      'USER_NOT_MANAGEABLE',
      'VALIDATION_ERROR',
      'VERSION_CONFLICT',
      'VIDEO_PLAYBACK_UNAVAILABLE',
    ]);
  });

  it('keeps the catalogue codes in sync with API_ERROR and HTTP fallbacks', () => {
    const catalogue = readFileSync(
      new URL('../../../../../docs/api/error-codes.md', import.meta.url),
      'utf8',
    );
    const documentedCodes = [...catalogue.matchAll(/^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/gm)]
      .map((match) => match[1])
      .filter((code): code is string => code !== undefined);
    const apiCodes = Object.values(API_ERROR).map(({ code }) => code);
    const fallbackCodes = Object.values(HTTP_ERROR_CODES).filter(
      (code): code is string => code !== undefined,
    );
    const definedCodes = [...new Set([...apiCodes, ...fallbackCodes])].sort((left, right) =>
      left.localeCompare(right),
    );

    expect(new Set(documentedCodes).size).toBe(documentedCodes.length);
    expect(documentedCodes.sort((left, right) => left.localeCompare(right))).toEqual(definedCodes);
  });

  it('keeps frontend-dependent code strings stable', () => {
    const codes = [
      'PASSWORD_CHANGE_REQUIRED',
      'SCHOOL_REQUIRED',
      'SCHOOL_INACTIVE',
      'CANNOT_RESET_OWN_PASSWORD',
      'STEAMX_ID_NOT_RENAMABLE',
      'STEAMX_ID_TAKEN',
      'INVALID_STEAMX_ID',
      'USER_NOT_MANAGEABLE',
      'RESOURCE_IN_USE',
      'CLASS_SECTION_EXISTS',
      'SCHOOL_CODE_EXISTS',
      'SUBSCRIPTION_OVERLAP',
      'DELIVERY_CAP_BELOW_ACTIVE',
      'VERSION_CONFLICT',
      'PASSWORD_POLICY',
      'VALIDATION_ERROR',
    ] as const;

    for (const code of codes) {
      expect(API_ERROR[code].code).toBe(code);
    }
  });
});
