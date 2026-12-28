/** What a student loses by submitting, and what to say when submitting fails. */
import type { ActionFailure } from '@/components/ui/error-state';
import { ApiError } from '@/lib/api-client';
import { API_ERROR_CODE, getErrorKind, hasErrorCode } from '@/lib/api-errors';
import type { StudentAssignmentDetail, StudentAssignmentItem } from './types';

/** The text or option id of the last submission, by question. */
export function getSubmittedAnswers({ submission }: StudentAssignmentDetail) {
  return Object.fromEntries(
    (submission?.answers ?? []).map(({ itemId, answerText, selectedOptionId }) => [
      itemId,
      answerText ?? selectedOptionId ?? '',
    ]),
  );
}

/**
 * A teacher saving the questions gives every question and option a new id. Matches the unchanged
 * ones, old id to new, so what the student added can move across.
 */
export function matchReplacedQuestions(
  before: StudentAssignmentItem[],
  after: StudentAssignmentItem[],
) {
  const items: Record<string, string> = {};
  const options: Record<string, string> = {};
  const fresh = after.filter(({ id }) => !before.some((old) => old.id === id));
  for (const old of before) {
    if (after.some(({ id }) => id === old.id)) continue;
    const index = fresh.findIndex(({ type, prompt }) => type === old.type && prompt === old.prompt);
    if (index < 0) continue;
    const [match] = fresh.splice(index, 1);
    items[old.id] = match.id;
    for (const option of old.options) {
      const same = match.options.find(({ text }) => text === option.text);
      if (same) options[option.id] = same.id;
    }
  }
  return { items, options };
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

/** The server's rules a student can do something about. */
const ITEM_RULE_MESSAGES: Partial<Record<string, string>> = {
  answerTextRequired: 'Write an answer.',
  answerTextTooLong: 'This answer is too long.',
  selectedOptionRequired: 'Select one option.',
  selectedOptionInvalid: 'Select one option.',
  fileRequired: 'Add at least one file.',
  tooManyFiles: 'There are too many files for this question.',
  fileTypeOrSizeInvalid: 'A file has the wrong type or size. Choose another file.',
  uploadedFileTypeOrSizeInvalid: 'A file has the wrong type or size. Choose another file.',
};

/** A message per question the server refused (SUBMISSION_INVALID `details`: [{ itemId, rule }]). */
export function getItemErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !hasErrorCode(error, API_ERROR_CODE.SUBMISSION_INVALID)) {
    return {};
  }
  const details: unknown = error.details;
  if (!Array.isArray(details)) return {};
  return Object.fromEntries(
    (details as { itemId?: unknown; rule?: unknown }[]).flatMap(({ itemId, rule }) =>
      typeof itemId === 'string'
        ? [[itemId, ITEM_RULE_MESSAGES[String(rule)] ?? 'This answer was not accepted. Check it.']]
        : [],
    ),
  );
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
