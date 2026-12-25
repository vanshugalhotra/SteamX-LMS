import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODE,
  getErrorKind,
  getErrorMessage,
  getErrorMessageWithRef,
  getSupportRequestId,
  isRetryable,
  getErrorMessages,
  getFieldErrors,
  hasErrorCode,
  isStatus404,
} from './api-errors';
import { ApiError } from './api-client';

const apiError = (status: number, code?: string, details?: unknown) =>
  new ApiError(status, 'debug message', { code, details });

describe('hasErrorCode', () => {
  it('matches only ApiError with the same code', () => {
    expect(hasErrorCode(apiError(403, 'FORBIDDEN'), API_ERROR_CODE.FORBIDDEN)).toBe(true);
    expect(hasErrorCode(apiError(403, 'FORBIDDEN'), API_ERROR_CODE.NOT_FOUND)).toBe(false);
    expect(hasErrorCode(new Error('x'), API_ERROR_CODE.FORBIDDEN)).toBe(false);
  });
});

describe('isStatus404', () => {
  it('is true for a 404', () => {
    expect(isStatus404(apiError(404))).toBe(true);
  });

  it('is false for a 400', () => {
    expect(isStatus404(apiError(400))).toBe(false);
  });

  it('is false for a non-ApiError', () => {
    expect(isStatus404({ status: 404 })).toBe(false);
  });
});

describe('getErrorMessage', () => {
  it('returns a generic message for non-ApiError values', () => {
    expect(getErrorMessage(new Error('boom'))).toBe(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
    expect(getErrorMessage(null)).toBe(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
  });

  it('returns the network message when status is 0', () => {
    expect(getErrorMessage(new ApiError(0, 'Network error'))).toBe(
      "We can't reach the server. Check your internet connection and try again.",
    );
  });

  it('maps a known code to its default message', () => {
    expect(getErrorMessage(apiError(409, 'SCHOOL_CODE_EXISTS'))).toBe(
      'This school code is already in use.',
    );
    expect(getErrorMessage(apiError(403, API_ERROR_CODE.PERMISSION_REQUIRED))).toBe(
      'Your account is missing the permission required for this action. Ask an administrator to review your access.',
    );
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.TEACHER_ALREADY_ASSIGNED))).toBe(
      'This teacher is already assigned to this delivery.',
    );
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.DELIVERY_NOT_ACTIVE))).toBe(
      'This delivery is inactive.',
    );
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.STUDENT_NOT_ACTIVE))).toBe(
      'This student is inactive.',
    );
  });

  it('treats a 401 outside the login form as an expired session', () => {
    expect(getErrorMessage(apiError(401, API_ERROR_CODE.AUTHENTICATION_FAILED))).toBe(
      'Your session has expired. Please sign in again.',
    );
  });

  it.each([
    API_ERROR_CODE.UPLOAD_NOT_COMPLETE,
    API_ERROR_CODE.MIME_NOT_ALLOWED,
    API_ERROR_CODE.FILE_SIZE_INVALID,
    API_ERROR_CODE.FILE_TOO_SMALL,
    API_ERROR_CODE.FILE_TOO_LARGE,
  ])('explains the upload error %s instead of using the generic text', (code) => {
    expect(getErrorMessage(apiError(400, code))).not.toBe(getErrorMessage(apiError(400)));
  });

  it('maps curriculum error codes to their default messages', () => {
    expect(getErrorMessage(apiError(400, API_ERROR_CODE.INVALID_ORDER))).toBe(
      'The order is not valid. Please refresh and try again.',
    );
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.PARENT_NOT_ACTIVE))).toBe(
      'The course or module it belongs to must be published first.',
    );
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.INVALID_STATUS_TRANSITION))).toBe(
      'This status change is not allowed.',
    );
    expect(getErrorMessage(apiError(404, API_ERROR_CODE.LESSON_NOT_FOUND))).toBe(
      "We couldn't find this lesson.",
    );
    expect(getErrorMessage(apiError(404, API_ERROR_CODE.MODULE_NOT_FOUND))).toBe(
      "We couldn't find this module.",
    );
  });

  it('maps assignment lifecycle errors to specific messages', () => {
    expect(getErrorMessage(apiError(409, API_ERROR_CODE.ASSIGNMENT_BLUEPRINT_INVALID))).toBe(
      'Assignment blueprint cannot be activated. Complete the title and blueprint items first.',
    );
    expect(
      getErrorMessage(apiError(409, API_ERROR_CODE.ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION)),
    ).toBe('This assignment template status change is not allowed.');
  });

  it('prefers a feature-specific override for the code', () => {
    const error = apiError(401, 'UNAUTHORIZED');
    expect(getErrorMessage(error, { UNAUTHORIZED: 'Wrong SteamX ID or password.' })).toBe(
      'Wrong SteamX ID or password.',
    );
  });

  it('ignores overrides for other codes', () => {
    const error = apiError(401, 'UNAUTHORIZED');
    expect(getErrorMessage(error, { FORBIDDEN: 'nope' })).toBe(
      'Your session has expired. Please sign in again.',
    );
  });

  it('falls back to the HTTP status when the code is unknown', () => {
    expect(getErrorMessage(apiError(404, 'SOMETHING_NEW'))).toBe(
      "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
    );
    expect(getErrorMessage(apiError(429))).toBe('Too many requests. Please try again later.');
  });

  it('falls back to the generic message for unknown code and status', () => {
    expect(getErrorMessage(apiError(418, 'TEAPOT'))).toBe(
      'Something went wrong. Please try again, and contact support if it keeps happening.',
    );
  });

  it('does not treat Object prototype keys as known codes', () => {
    expect(getErrorMessage(apiError(500, 'toString'))).toBe(
      'Something went wrong on our side. Please try again, and contact support if it keeps happening.',
    );
  });
});

describe('getErrorMessages', () => {
  it('wraps a normal error in a one-item array', () => {
    expect(getErrorMessages(apiError(404, 'NOT_FOUND'))).toEqual([
      "We couldn't find what you were looking for. It may have been removed, or you may not have access.",
    ]);
  });

  it('expands PASSWORD_POLICY into one message per violated rule', () => {
    const error = apiError(400, 'PASSWORD_POLICY', ['PASSWORD_LENGTH', 'PASSWORD_COMMON']);
    expect(getErrorMessages(error)).toEqual([
      'Password must be between 8 and 100 characters.',
      'Password is too common.',
    ]);
  });

  it('uses the fallback for unknown rules and removes duplicates', () => {
    const error = apiError(400, 'PASSWORD_POLICY', ['NEW_RULE', 'OTHER_RULE']);
    expect(getErrorMessages(error)).toEqual(['Password does not meet the policy.']);
  });

  it('uses the fallback when details are missing or not an array', () => {
    expect(getErrorMessages(apiError(400, 'PASSWORD_POLICY'))).toEqual([
      'Password does not meet the policy.',
    ]);
    expect(getErrorMessages(apiError(400, 'PASSWORD_POLICY', []))).toEqual([
      'Password does not meet the policy.',
    ]);
  });

  it('ignores non-string details', () => {
    const error = apiError(400, 'PASSWORD_POLICY', [42, 'PASSWORD_WHITESPACE', null]);
    expect(getErrorMessages(error)).toEqual(['Password must not start or end with spaces.']);
  });

  it('applies the PASSWORD_POLICY override as the fallback', () => {
    const error = apiError(400, 'PASSWORD_POLICY', []);
    expect(getErrorMessages(error, { PASSWORD_POLICY: 'Pick a stronger password.' })).toEqual([
      'Pick a stronger password.',
    ]);
  });
});

describe('getFieldErrors', () => {
  it('returns the first message per field for VALIDATION_ERROR', () => {
    const error = apiError(400, 'VALIDATION_ERROR', [
      { field: 'name', errors: ['name should not be empty', 'name must be a string'] },
      { field: 'email', errors: ['email must be an email'] },
    ]);
    expect(getFieldErrors(error)).toEqual({
      name: 'name should not be empty',
      email: 'email must be an email',
    });
  });

  it('returns {} for other error codes and non-ApiError values', () => {
    expect(getFieldErrors(apiError(400, 'BAD_REQUEST', [{ field: 'a', errors: ['x'] }]))).toEqual(
      {},
    );
    expect(getFieldErrors(new Error('x'))).toEqual({});
  });

  it('returns {} when details is not an array', () => {
    expect(getFieldErrors(apiError(400, 'VALIDATION_ERROR', 'oops'))).toEqual({});
    expect(getFieldErrors(apiError(400, 'VALIDATION_ERROR'))).toEqual({});
  });

  it('skips malformed entries', () => {
    const error = apiError(400, 'VALIDATION_ERROR', [
      null,
      'text',
      { field: 1, errors: ['x'] },
      { field: 'a', errors: 'x' },
      { field: 'b', errors: [] },
      { field: 'c', errors: [7] },
      { field: 'ok', errors: ['fine'] },
    ]);
    expect(getFieldErrors(error)).toEqual({ ok: 'fine' });
  });
});

describe('central mapping: code, then status, then network/unknown', () => {
  const status = (s: number, code?: string, requestId?: string) =>
    new ApiError(s, 'raw backend text', { code, requestId });

  it('gives every code in docs/api/error-codes.md a non-empty message and never leaks raw text', () => {
    for (const code of Object.values(API_ERROR_CODE)) {
      const message = getErrorMessage(status(409, code));
      expect(message.length).toBeGreaterThan(0);
      expect(message).not.toContain('raw backend text');
      expect(message).not.toContain('undefined');
    }
  });

  it('does not know codes the backend never sends', () => {
    expect(Object.values(API_ERROR_CODE)).not.toContain('CLASS_SECTION_IN_USE');
    expect(Object.values(API_ERROR_CODE)).not.toContain('STEAMX_ID_NOT_RENAMABLE');
  });

  it('prefers the code over the status', () => {
    expect(getErrorMessage(status(409, 'SCHOOL_NOT_INACTIVE'))).toMatch(/Deactivate the school/);
    expect(getErrorMessage(status(503, 'STORAGE_UNAVAILABLE'))).toMatch(/File storage/);
  });

  it('falls back to a status-based message for unknown codes', () => {
    expect(getErrorMessage(status(503, 'NEW_CODE'))).toMatch(/temporarily unavailable/);
    expect(getErrorMessage(status(504))).toMatch(/taking too long/);
    expect(getErrorMessage(status(422))).toMatch(/could not process/i);
    expect(getErrorMessage(status(409, 'NEW_CODE'))).toMatch(/conflicts/);
  });

  it('uses a calm generic message for unknown failures and non-API errors', () => {
    expect(getErrorMessage(status(418, 'TEAPOT'))).toMatch(/contact support/);
    expect(getErrorMessage(undefined)).toMatch(/contact support/);
    expect(getErrorMessage(new ApiError(200, 'Invalid response from server.'))).toMatch(
      /contact support/,
    );
  });

  it('classifies errors by behavior', () => {
    expect(getErrorKind(status(0))).toBe('network');
    expect(getErrorKind(status(401))).toBe('unauthorized');
    expect(getErrorKind(status(403))).toBe('forbidden');
    expect(getErrorKind(status(404))).toBe('not-found');
    expect(getErrorKind(status(400, 'VALIDATION_ERROR'))).toBe('validation');
    expect(getErrorKind(status(409))).toBe('conflict');
    expect(getErrorKind(status(429))).toBe('rate-limited');
    expect(getErrorKind(status(503))).toBe('server');
    expect(getErrorKind(new Error('x'))).toBe('unknown');
  });

  it('only retries when retrying can help', () => {
    expect(isRetryable(status(404))).toBe(false);
    expect(isRetryable(status(403))).toBe(false);
    expect(isRetryable(status(401))).toBe(false);
    expect(isRetryable(status(503))).toBe(true);
    expect(isRetryable(status(0))).toBe(true);
  });

  it('exposes the requestId only for unexpected errors', () => {
    expect(getSupportRequestId(status(500, 'INTERNAL_ERROR', 'req-1'))).toBe('req-1');
    expect(getSupportRequestId(status(503, 'DATABASE_UNAVAILABLE', 'req-2'))).toBe('req-2');
    expect(getSupportRequestId(status(404, 'NOT_FOUND', 'req-3'))).toBeUndefined();
    expect(getSupportRequestId(status(409, 'SCHOOL_INACTIVE', 'req-4'))).toBeUndefined();
    expect(getSupportRequestId(status(500, 'INTERNAL_ERROR'))).toBeUndefined();
    expect(getErrorMessageWithRef(status(500, 'INTERNAL_ERROR', 'req-1'))).toContain(
      '(Reference: req-1)',
    );
    expect(getErrorMessageWithRef(status(404, 'NOT_FOUND', 'req-3'))).not.toContain('Reference');
  });
});
