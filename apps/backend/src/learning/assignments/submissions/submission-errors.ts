/** Classifies submit rejections from the repository check, the DB triggers and the unique index. */
import {
  getPostgresCode,
  getPrismaReason,
  isDbGuardViolation,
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

export const SUBMISSION_GUARD_REJECTION = {
  RESUBMISSION_DISABLED: 'RESUBMISSION_DISABLED',
  COURSE_ACCESS_ENDED: 'COURSE_ACCESS_ENDED',
  NOT_AVAILABLE: 'NOT_AVAILABLE',
} as const;

export type SubmissionGuardRejection =
  (typeof SUBMISSION_GUARD_REJECTION)[keyof typeof SUBMISSION_GUARD_REJECTION];

/** Raised by the repository when its in-transaction check rejects a submit before the triggers run. */
export class SubmissionRejectedError extends Error {
  constructor(readonly rejection: SubmissionGuardRejection) {
    super(`Submission rejected: ${rejection}.`);
    this.name = SubmissionRejectedError.name;
  }
}

/**
 * Names the `guard_submission_insert` rejection (insert and resubmit triggers), or undefined for any
 * other error. Messages are matched lowercased because the trigger text mixes case ("PUBLISHED").
 */
export function submissionGuardRejection(error: unknown): SubmissionGuardRejection | undefined {
  if (!isDbGuardViolation(error)) {
    return undefined;
  }
  const reason = getPrismaReason(error).toLowerCase();
  if (reason.includes('assignment does not allow resubmission')) {
    return SUBMISSION_GUARD_REJECTION.RESUBMISSION_DISABLED;
  }
  if (reason.includes('submissions require current course access')) {
    return SUBMISSION_GUARD_REJECTION.COURSE_ACCESS_ENDED;
  }
  if (reason.includes('submissions require')) {
    return SUBMISSION_GUARD_REJECTION.NOT_AVAILABLE;
  }
  return undefined;
}
