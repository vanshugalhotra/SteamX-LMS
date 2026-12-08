import {
  getPostgresCode,
  getPrismaReason,
  isPrismaKnownError,
} from '../../../common/errors/prisma-error.js';

export function isSubmissionUniqueViolation(error: unknown): boolean {
  if (getPostgresCode(error) === '23505') {
    const reason = getPrismaReason(error).toLowerCase();
    return (
      reason.includes('submissions') && reason.includes('assignment') && reason.includes('student')
    );
  }
  if (!isPrismaKnownError(error) || error.code !== 'P2002') {
    return false;
  }
  const target = JSON.stringify(error.meta ?? '').toLowerCase();
  return target.includes('assignment') && target.includes('student');
}

export function isResubmissionDisabledViolation(error: unknown): boolean {
  return (
    getPostgresCode(error) === '23000' &&
    collectErrorText(error).includes('assignment does not allow resubmission')
  );
}

export function isSubmissionGuardViolation(error: unknown): boolean {
  const text = collectErrorText(error);
  return (
    getPostgresCode(error) === '23000' &&
    (text.includes('trg_submissions_validate_insert') ||
      text.includes('submissions require a published assignment') ||
      text.includes('submissions require an active enrollment') ||
      text.includes('submissions require current course access'))
  );
}

function collectErrorText(value: unknown, depth = 0): string {
  if (depth > 4 || value === null || typeof value !== 'object') {
    return '';
  }
  if (value instanceof Error) {
    return `${value.message} ${collectErrorText(value.cause, depth + 1)}`;
  }
  const record = value as Record<string, unknown>;
  const fields = [
    'message',
    'constraint',
    'detail',
    'cause',
    'driverAdapterError',
    'reason',
    'meta',
  ];
  return fields
    .map((field) => {
      const entry = record[field];
      return typeof entry === 'string' ? entry : collectErrorText(entry, depth + 1);
    })
    .join(' ')
    .toLowerCase();
}
