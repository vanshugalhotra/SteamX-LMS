/** The questions of an assignment the student can still submit, for the first time or again. */
import { useEffect, useRef, useState } from 'react';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useSession } from '@/features/auth/queries';
import { API_ERROR_CODE, getErrorKind, hasErrorCode } from '@/lib/api-errors';
import { isAbortError } from '@/lib/put-to-storage';
import { SubmissionFilePutError } from '../../api/put-submission-file';
import { draftKey, readDraft, removeDraft, saveDraft } from '../../model/submission-draft';
import {
  describeSubmitFailure,
  getItemErrors,
  getSubmitWarning,
  getSubmittedAnswers,
  matchReplacedQuestions,
} from '../../model/submission-rules';
import type { StudentAssignmentDetail, StudentAssignmentItem } from '../../model/types';
import { studentAssignmentKeys, useSubmitStudentAssignment } from '../../queries';
import {
  answerControlId,
  toAnswerPayload,
  validateSubmission,
} from '../../model/submission-validation';
import { ChoiceQuestion } from './ChoiceQuestion';
import { questionListClass } from './QuestionCard';
import { FileQuestion } from './FileQuestion';
import { SubmittedFiles } from './SubmittedFiles';
import { TextQuestion } from './TextQuestion';
import { useSubmissionFiles } from './use-submission-files';
import { sectionTitleClass } from '../student-styles';

/** An option id, which means nothing to a student. */
const OPTION_ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** Give it a new key after a submit, so it starts again from the new submission. */
export function SubmissionForm({
  deliveryId,
  detail,
  onSubmitted,
  onAlreadySubmitted,
  onRefresh,
  onUnsentChange,
}: {
  deliveryId: string;
  detail: StudentAssignmentDetail;
  onSubmitted: (submittedAt: string) => void;
  /** The work was sent before, e.g. from another tab, and can't be sent again. */
  onAlreadySubmitted: () => void;
  /** Loads the assignment again. */
  onRefresh: () => Promise<StudentAssignmentDetail | undefined>;
  /** While true, the page must keep this form, whatever a reload says. */
  onUnsentChange: (hasUnsent: boolean) => void;
}) {
  const { submission } = detail;
  const submittedAt = submission?.submittedAt ?? null;
  const studentId = useSession()?.id;
  // Kept from the first render: an ended session clears the profile, but the draft must stay.
  const [storageKey] = useState(() => studentId && draftKey(studentId, deliveryId, detail.id));
  const submittedAnswers = getSubmittedAnswers(detail);
  // Only what the student changed, so a reload can update the rest.
  const [edits, setEdits] = useState<Record<string, string>>(() =>
    storageKey ? readDraft(storageKey, submittedAt) : {},
  );
  const answers: Record<string, string> = { ...submittedAnswers, ...edits };
  const uploads = useSubmissionFiles(deliveryId, detail.id);
  const submit = useSubmitStudentAssignment();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const queryClient = useQueryClient();
  // State updates too late to stop the second click of a double click.
  const sending = useRef(false);
  const unmounted = useRef(false);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  const [seenItems, setSeenItems] = useState(detail.items);
  if (seenItems !== detail.items) {
    setSeenItems(detail.items);
    const moved = matchReplacedQuestions(seenItems, detail.items);
    const next = Object.fromEntries(
      Object.entries(edits).map(([id, value]) =>
        id in moved.items ? [moved.items[id], moved.options[value] ?? value] : [id, value],
      ),
    );
    setEdits(next);
    uploads.move(moved.items);
    if (storageKey && Object.keys(next).length > 0) {
      saveDraft(storageKey, { submittedAt, answers: next });
    }
  }

  // Work for questions that were changed or removed stays on the page, where it can be copied.
  const itemIds = detail.items.map(({ id }) => id);
  const leftOver = [
    ...Object.entries(edits)
      .filter(([id, value]) => !itemIds.includes(id) && value.trim() && !OPTION_ID.test(value))
      .map(([id, value]) => ({ id, text: value })),
    ...Object.entries(uploads.files)
      .filter(([id]) => !itemIds.includes(id))
      .flatMap(([, list]) => list.map(({ id, file }) => ({ id, text: file.name }))),
  ];
  const hasChanges =
    uploads.hasFiles ||
    leftOver.length > 0 ||
    detail.items.some(
      ({ id }) => (answers[id] ?? '').trim() !== (submittedAnswers[id] ?? '').trim(),
    );
  const canSend = submission === null || hasChanges;
  const warning = getSubmitWarning(detail);
  useEffect(() => {
    onUnsentChange(hasChanges);
  }, [hasChanges, onUnsentChange]);

  const chosen = Object.values(uploads.files).flat();
  const uploaded = chosen.filter(({ status }) => status === 'succeeded').at(-1);
  const uploading = chosen.find(({ status }) => status === 'uploading');
  const notUploaded = chosen.find(({ status }) => status === 'failed');
  // No percent: it would be read out on every step.
  const announcement = [
    uploaded && `${uploaded.file.name} uploaded.`,
    notUploaded && `${notUploaded.file.name} upload failed.`,
    uploading ? `Uploading ${uploading.file.name}.` : isSending && 'Submitting.',
  ]
    .filter(Boolean)
    .join(' ');

  const setError = (itemId: string, message: string) => {
    setErrors((current) => ({ ...current, [itemId]: message }));
  };

  const changeAnswer = (itemId: string, value: string) => {
    const next = { ...edits, [itemId]: value };
    setEdits(next);
    setError(itemId, '');
    if (storageKey) saveDraft(storageKey, { submittedAt, answers: next });
  };

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    setIsSending(true);
    setFailure(null);
    let sent = false;
    try {
      const files = await uploads.uploadAll(itemIds);
      if (unmounted.current) return;
      sent = true;
      const saved = await submit.mutateAsync({
        deliveryId,
        assignmentId: detail.id,
        payload: {
          answers: toAnswerPayload(detail.items, answers),
          ...(files.length > 0 ? { files } : {}),
        },
      });
      // The reload after submitting has replaced this form by now, so only the page can say it.
      if (storageKey) removeDraft(storageKey);
      onSubmitted(saved.submittedAt);
    } catch (error) {
      if (isAbortError(error)) return;
      if (hasErrorCode(error, API_ERROR_CODE.SUBMISSION_ALREADY_EXISTS)) {
        if (storageKey) removeDraft(storageKey);
        onAlreadySubmitted();
        return;
      }
      setErrors(getItemErrors(error));
      // Refused: the assignment changed after the page loaded, so load it again.
      if (
        ['forbidden', 'not-found'].includes(getErrorKind(error)) ||
        hasErrorCode(error, API_ERROR_CODE.SUBMISSION_INVALID)
      ) {
        void queryClient.invalidateQueries({ queryKey: studentAssignmentKeys.all });
      }
      if (hasErrorCode(error, API_ERROR_CODE.SUBMISSION_UPLOAD_NOT_COMPLETE)) {
        uploads.forgetUploads();
      }
      setFailure(
        error instanceof SubmissionFilePutError
          ? "Not submitted. A file couldn't be uploaded. Your answers are still here. Try again."
          : describeSubmitFailure(error, sent),
      );
    } finally {
      sending.current = false;
      setIsSending(false);
    }
  };

  const handleSubmit = async () => {
    if (sending.current || !canSend) return;
    const found = validateSubmission(detail.items, answers, uploads.files);
    setErrors(found);
    const firstInvalid = detail.items.find(({ id }) => found[id]);
    if (firstInvalid) {
      document.getElementById(answerControlId(firstInvalid))?.focus();
      return;
    }
    let latest = detail;
    // A grade may have arrived since the page loaded. Offline, the send itself reports the failure.
    if (submission && onlineManager.isOnline()) {
      sending.current = true;
      setIsChecking(true);
      latest = (await onRefresh()) ?? detail;
      sending.current = false;
      setIsChecking(false);
      if (unmounted.current) return;
    }
    if (getSubmitWarning(latest)) setConfirmOpen(true);
    else void send();
  };

  const renderQuestion = (item: StudentAssignmentItem) => {
    // Also locked during the check: an edit made then would miss validation.
    const shared = { item, error: errors[item.id], disabled: isSending || isChecking };
    const value = answers[item.id] ?? '';
    const onChange = (next: string) => {
      changeAnswer(item.id, next);
    };
    if (item.type === 'TEXT') {
      return <TextQuestion key={item.id} {...shared} value={value} onChange={onChange} />;
    }
    if (item.type === 'SINGLE_CHOICE') {
      const answer = submission?.answers.find(({ itemId }) => itemId === item.id);
      return (
        <ChoiceQuestion
          key={item.id}
          {...shared}
          value={value}
          isCorrect={answer?.selectedOptionId === value ? answer.isCorrect : null}
          onChange={onChange}
        />
      );
    }
    const oldFiles = submission?.files.filter(({ itemId }) => itemId === item.id) ?? [];
    return (
      <FileQuestion
        key={item.id}
        {...shared}
        files={uploads.files[item.id] ?? []}
        isResubmission={submission !== null}
        onAdd={(files) => {
          setError(item.id, uploads.add(item, files));
        }}
        onRemove={(id) => {
          uploads.remove(item.id, id);
          setError(item.id, '');
        }}
      >
        {oldFiles.length > 0 && (
          <div className="mt-3">
            <p className="text-sm font-semibold">Files you submitted</p>
            <SubmittedFiles deliveryId={deliveryId} assignmentId={detail.id} files={oldFiles} />
          </div>
        )}
      </FileQuestion>
    );
  };

  const missing = validateSubmission(detail.items, answers, uploads.files);
  const ready = detail.items.filter(({ id }) => !missing[id]).length;
  const verb = submission ? 'Resubmit' : 'Submit';
  const hint = canSend
    ? storageKey && 'Your answers are kept in this tab until you submit.'
    : 'Change an answer to resubmit.';

  return (
    <form
      aria-labelledby="assignment-questions-title"
      className="rounded-lg border border-border bg-white"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
      noValidate
    >
      <UnsavedChangesGuard
        when={hasChanges && !submit.isSuccess}
        title="Leave without submitting?"
        description={
          storageKey
            ? 'Your answers stay in this tab, but files you chose are not kept.'
            : undefined
        }
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border px-4 py-3 sm:px-6">
        <h2 id="assignment-questions-title" className={sectionTitleClass}>
          Questions
        </h2>
        {canSend && (
          <p className="text-sm text-neutral-600">
            {ready} of {detail.items.length} answered
          </p>
        )}
      </div>
      {submission && !detail.canSubmit && !isSending && (
        <Alert variant="warning" className="m-4 sm:mx-6">
          This work was already submitted. What you added is still here.
        </Alert>
      )}
      {leftOver.length > 0 && (
        <Alert variant="warning" className="m-4 sm:mx-6" title="Your teacher changed the questions">
          <p>This is kept from before. Add it to the questions below.</p>
          <ul className="mt-2 grid gap-1">
            {leftOver.map(({ id, text }) => (
              <li key={id} className="whitespace-pre-wrap wrap-anywhere">
                {text}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <ol className={questionListClass}>{detail.items.map(renderQuestion)}</ol>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {failure && <ActionError failure={failure} className="mx-4 mb-4 sm:mx-6" />}
      <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:px-6 sm:items-center sm:justify-between">
        <p id="submit-hint" className="text-sm text-neutral-600">
          {hint}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row-reverse">
          <Button
            ref={submitButtonRef}
            type="submit"
            loading={isSending || isChecking}
            disabled={!canSend}
            aria-describedby="submit-hint"
          >
            {uploads.isUploading ? 'Uploading…' : isSending ? 'Submitting…' : `${verb} assignment`}
          </Button>
          {uploads.isUploading && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                uploads.cancel();
                // This button disappears, so keep the focus in the form.
                submitButtonRef.current?.focus();
              }}
            >
              Cancel upload
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`${verb} ${detail.title}?`}
        description={warning}
        confirmLabel={verb}
        onCancel={() => {
          setConfirmOpen(false);
        }}
        onConfirm={() => {
          setConfirmOpen(false);
          void send();
        }}
      />
    </form>
  );
}
