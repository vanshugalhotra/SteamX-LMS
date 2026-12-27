/** What a student loses by submitting, and what to say when submitting fails. */
import type { ActionFailure } from '@/components/ui/error-state';
import { getErrorKind } from '@/lib/api-errors';
import type { StudentAssignmentDetail } from './types';

/** The text or option id of the last submission, by question. */
export function getSubmittedAnswers({ submission }: StudentAssignmentDetail) {
  return Object.fromEntries(
    (submission?.answers ?? []).map(({ itemId, answerText, selectedOptionId }) => [
      itemId,
      answerText ?? selectedOptionId ?? '',
    ]),
  );
}

/** Asked before submitting. Empty when nothing is lost, so there is nothing to ask. */
export function getSubmitWarning(detail: StudentAssignmentDetail, now = new Date()): string {
  const { submission, dueAt, allowResubmission, items } = detail;
  if (!submission) return allowResubmission ? '' : "You can't change it afterwards.";

  const warnings: string[] = [];
  if (submission.grade) {
    warnings.push(
      items.every(({ type }) => type === 'SINGLE_CHOICE')
        ? 'Your new answers get a new score.'
        : `Your ${submission.grade.letter} and feedback will be removed until your teacher grades again.`,
    );
  }
  // Work that is late already loses nothing by being late again.
  if (dueAt && now > new Date(dueAt) && !submission.isLate) {
    warnings.push('The due date has passed, so this will count as late.');
  }
  return warnings.join(' ');
}

/** `sent` is false when the failure came before the submit request, e.g. during an upload. */
export function describeSubmitFailure(error: unknown, sent: boolean): ActionFailure {
  const kind = getErrorKind(error);
  // The answer got lost on the way back: the server may have the work. Sending it twice is safe.
  const isUnsure = sent && (kind === 'network' || kind === 'server' || kind === 'unknown');
  return {
    error,
    context: isUnsure
      ? "We couldn't confirm your submission. Your answers are still here."
      : 'Not submitted. Your answers are still here.',
    overrides: {
      SUBSCRIPTION_EXPIRED: 'Access to this course has ended. Ask your teacher.',
      NOT_FOUND: 'This assignment is no longer available. Ask your teacher.',
      SUBMISSION_UPLOAD_NOT_COMPLETE: 'Your files need to be uploaded again. Try again.',
    },
  };
}
