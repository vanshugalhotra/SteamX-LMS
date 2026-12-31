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
} from './api-errors';
import { ApiError } from './api-client';

const apiError = (status: number, code?: string, details?: unknown) =>
  new ApiError(status, 'debug message', { code, details });

describe('getErrorMessage', () => {
  it('returns the network message when status is 0', () => {
    expect(getErrorMessage(new ApiError(0, 'Network error'))).toBe(
      "We can't reach the server. Check your internet connection and try again.",
    );
  });

  it('treats a 401 outside the login form as an expired session', () => {
    expect(getErrorMessage(apiError(401, API_ERROR_CODE.AUTHENTICATION_FAILED))).toBe(
      'Your session has expired. Please sign in again.',
    );
  });

  it('prefers a feature-specific override for the code', () => {
    const error = apiError(401, 'UNAUTHORIZED');
    expect(getErrorMessage(error, { UNAUTHORIZED: 'Wrong STEAMX ID or password.' })).toBe(
      'Wrong STEAMX ID or password.',
    );
  });

  it('does not treat Object prototype keys as known codes', () => {
    expect(getErrorMessage(apiError(500, 'toString'))).toBe(
      'Something went wrong on our side. Please try again, and contact support if it keeps happening.',
    );
  });
});

describe('getErrorMessages', () => {
  it('expands PASSWORD_POLICY into one message per violated rule', () => {
    const error = apiError(400, 'PASSWORD_POLICY', ['PASSWORD_LENGTH', 'PASSWORD_COMMON']);
    expect(getErrorMessages(error)).toEqual([
      'Password must be between 8 and 100 characters.',
      'Password is too common.',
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

  it('prefers the code over the status', () => {
    expect(getErrorMessage(status(409, 'SCHOOL_NOT_INACTIVE'))).toMatch(/Deactivate the school/);
    expect(getErrorMessage(status(503, 'STORAGE_UNAVAILABLE'))).toMatch(/File storage/);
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
