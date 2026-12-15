import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { getErrorMessage, getFieldErrors } from '@/lib/api-errors';
import type {
  StudentAssignmentDetail,
  StudentSubmissionAnswerPayload,
  StudentSubmissionPayload,
} from '../model/types';
import { useSubmitStudentAssignment } from '../queries';
import { textMaxLength } from '../submission-validation';

const HTML_TAG_PATTERN = /<\/?[a-z][^>]*>/i;

interface StudentAssignmentSubmissionFormProps {
  deliveryId: string;
  detail: StudentAssignmentDetail;
}

export function StudentAssignmentSubmissionForm({
  deliveryId,
  detail,
}: StudentAssignmentSubmissionFormProps) {
  const submission = useSubmitStudentAssignment();
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const initialAnswers: Record<string, string> = {};
    for (const item of detail.items) {
      const existing = detail.submission?.answers.find((answer) => answer.itemId === item.id);
      if (item.type === 'TEXT') {
        initialAnswers[item.id] = existing?.answerText ?? '';
      } else if (item.type === 'SINGLE_CHOICE') {
        initialAnswers[item.id] = existing?.selectedOptionId ?? '';
      }
    }
    return initialAnswers;
  });
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const submitStartedRef = useRef(false);

  const supported = detail.items.every(
    (item) => item.type === 'TEXT' || item.type === 'SINGLE_CHOICE',
  );
  const canSubmit = supported && detail.items.length > 0 && detail.canSubmit;

  function validatePayload(): StudentSubmissionPayload | null {
    const errors: Record<string, string> = {};
    const payloadAnswers: StudentSubmissionAnswerPayload[] = [];
    const knownItemIds = new Set(detail.items.map((item) => item.id));

    if (!supported) {
      setValidationErrors({ form: 'This assignment includes an unsupported submission item.' });
      return null;
    }

    for (const item of detail.items) {
      if (!knownItemIds.has(item.id)) continue;
      const value = answers[item.id] ?? '';

      if (item.type === 'TEXT') {
        const trimmed = value.trim();
        const maxLength = textMaxLength(detail, item.id);
        if (!trimmed) {
          errors[item.id] = 'A written answer is required.';
        } else if (value.length > maxLength) {
          errors[item.id] = `The answer must be ${maxLength.toLocaleString()} characters or fewer.`;
        } else if (HTML_TAG_PATTERN.test(trimmed)) {
          errors[item.id] = 'Use plain text without HTML tags.';
        } else {
          payloadAnswers.push({ itemId: item.id, answerText: trimmed });
        }
      } else {
        const option = item.options.find((candidate) => candidate.id === value);
        if (!value || !option) {
          errors[item.id] = 'Select one option.';
        } else {
          payloadAnswers.push({ itemId: item.id, selectedOptionId: option.id });
        }
      }
    }

    if (payloadAnswers.length !== detail.items.length) {
      setValidationErrors(errors);
      return null;
    }

    setValidationErrors({});
    return { answers: payloadAnswers };
  }

  function submit(payload: StudentSubmissionPayload) {
    if (submitStartedRef.current || submission.isPending) return;
    submitStartedRef.current = true;
    setSuccessMessage('');
    submission.mutate(
      { deliveryId, assignmentId: detail.id, payload },
      {
        onSuccess: () => {
          setConfirmOpen(false);
          setSuccessMessage(
            detail.submission ? 'Your submission was resubmitted.' : 'Assignment submitted.',
          );
        },
        onSettled: () => {
          submitStartedRef.current = false;
        },
      },
    );
  }

  function requestSubmit() {
    if (submitStartedRef.current || submission.isPending || !canSubmit) return;
    const payload = validatePayload();
    if (!payload) return;
    if (detail.submission?.state === 'GRADED' && detail.allowResubmission) {
      setConfirmOpen(true);
      return;
    }
    submit(payload);
  }

  if (!supported) {
    return (
      <article className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Submission not supported</h2>
        <Alert className="mt-3">
          This assignment includes file-upload items. File submission is not available in this view.
        </Alert>
      </article>
    );
  }

  if (detail.items.length === 0) {
    return (
      <article className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Assignment questions</h2>
        <p className="mt-2 text-sm text-gray-600">This assignment has no submission items.</p>
      </article>
    );
  }

  const fieldErrors = submission.error ? getFieldErrors(submission.error) : {};
  const mutationMessage = submission.error
    ? getErrorMessage(submission.error, {
        SUBMISSION_ALREADY_EXISTS:
          'A submission already exists and resubmission is not allowed. Refresh and check the latest submission.',
        SUBMISSION_INVALID:
          'The submission was rejected. Check every answer and ensure each option belongs to its item.',
        SUBMISSION_UPLOAD_NOT_COMPLETE:
          'This assignment contains incomplete file-upload work and cannot be submitted here.',
      })
    : '';

  return (
    <form
      className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        requestSubmit();
      }}
      noValidate
    >
      <h2 className="text-lg font-semibold">Assignment questions</h2>
      {successMessage ? (
        <Alert variant="success" className="mt-4">
          {successMessage}
        </Alert>
      ) : null}
      {mutationMessage ? <Alert className="mt-4">{mutationMessage}</Alert> : null}
      <ol className="mt-4 grid gap-4">
        {detail.items.map((item) => {
          const error = validationErrors[item.id] ?? fieldErrors[item.id];
          if (item.type === 'TEXT') {
            const maxLength = textMaxLength(detail, item.id);
            const value = answers[item.id] ?? '';
            return (
              <li key={item.id} className="rounded-2xl border border-gray-200 p-4 sm:p-5">
                <label htmlFor={`answer-${item.id}`} className="text-sm font-semibold">
                  {item.position}. {item.prompt}
                </label>
                <p className="mt-1 text-xs text-gray-500">Written answer · Required</p>
                <textarea
                  id={`answer-${item.id}`}
                  value={value}
                  maxLength={maxLength}
                  disabled={!canSubmit || submission.isPending}
                  onChange={(event) => {
                    setAnswers((current) => ({ ...current, [item.id]: event.target.value }));
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={`answer-count-${item.id}${error ? ` answer-error-${item.id}` : ''}`}
                  className="mt-3 min-h-32 w-full resize-y rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/30 disabled:bg-gray-100"
                />
                <p id={`answer-count-${item.id}`} className="mt-2 text-xs text-gray-500">
                  {value.length} / {maxLength.toLocaleString()} characters
                  {' · '}
                  {Math.max(maxLength - value.length, 0).toLocaleString()} remaining
                </p>
                {error ? (
                  <p id={`answer-error-${item.id}`} className="mt-2 text-sm text-danger">
                    {error}
                  </p>
                ) : null}
              </li>
            );
          }

          const choiceError = validationErrors[item.id] ?? fieldErrors[item.id];
          return (
            <li key={item.id} className="rounded-2xl border border-gray-200 p-4 sm:p-5">
              <fieldset disabled={!canSubmit || submission.isPending}>
                <legend className="text-sm font-semibold">
                  {item.position}. {item.prompt}
                </legend>
                <p className="mt-1 text-xs text-gray-500">Single choice · Required</p>
                <div className="mt-3 grid gap-2">
                  {item.options.map((option) => (
                    <label
                      key={option.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 px-3.5 py-3 text-sm text-gray-800 outline-none has-focus-visible:border-ring has-focus-visible:ring-4 has-focus-visible:ring-ring/30"
                    >
                      <input
                        type="radio"
                        name={`answer-${item.id}`}
                        value={option.id}
                        checked={answers[item.id] === option.id}
                        onChange={() => {
                          setAnswers((current) => ({ ...current, [item.id]: option.id }));
                        }}
                        className="size-4 accent-brand-teal"
                      />
                      <span>{option.text}</span>
                    </label>
                  ))}
                </div>
                {choiceError ? (
                  <p role="alert" className="mt-2 text-sm text-danger">
                    {choiceError}
                  </p>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {detail.submission ? (
          <p className="self-center text-xs text-gray-600 sm:mr-auto">
            Latest submission: {new Date(detail.submission.submittedAt).toLocaleString()}
          </p>
        ) : null}
        <Button type="submit" disabled={!canSubmit || submission.isPending}>
          {submission.isPending
            ? detail.submission
              ? 'Resubmitting…'
              : 'Submitting…'
            : detail.submission
              ? 'Resubmit assignment'
              : 'Submit assignment'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Resubmit graded assignment?"
        description="This assignment has an existing grade. Resubmitting will replace the previous submission and may clear the grade."
        confirmLabel="Resubmit"
        pending={submission.isPending}
        pendingLabel="Resubmitting…"
        onCancel={() => {
          setConfirmOpen(false);
        }}
        onConfirm={() => {
          const payload = validatePayload();
          if (payload) submit(payload);
        }}
      />
    </form>
  );
}
