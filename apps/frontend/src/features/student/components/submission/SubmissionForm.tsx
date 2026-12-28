/** The questions of an assignment the student can still submit, for the first time or again. */
import { useEffect, useRef, useState } from 'react';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useSession } from '@/features/auth/queries';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { SubmissionFilePutError } from '../../api/put-submission-file';
import { draftKey, readDraft, removeDraft, saveDraft } from '../../model/submission-draft';
import {
  describeSubmitFailure,
  getSubmitWarning,
  getSubmittedAnswers,
} from '../../model/submission-rules';
import type { StudentAssignmentDetail, StudentAssignmentItem } from '../../model/types';
import { useSubmitStudentAssignment } from '../../queries';
import { answerControlId, toAnswerPayload, validateSubmission } from '../../submission-validation';
import { ChoiceQuestion } from './ChoiceQuestion';
import { FileQuestion } from './FileQuestion';
import { SubmittedFiles } from './SubmittedFiles';
import { TextQuestion } from './TextQuestion';
import { useSubmissionFiles } from './use-submission-files';
import { cardClass } from '@/components/ui/card-styles';
import { sectionTitleClass } from '../student-styles';

/** Render with key={submittedAt}: after a submit the form starts again from the new submission. */
export function SubmissionForm({
  deliveryId,
  detail,
  onSubmitted,
  onAlreadySubmitted,
}: {
  deliveryId: string;
  detail: StudentAssignmentDetail;
  onSubmitted: (submittedAt: string) => void;
  /** The work was sent before, e.g. from another tab, and can't be sent again. */
  onAlreadySubmitted: () => void;
}) {
  const { submission } = detail;
  const submittedAt = submission?.submittedAt ?? null;
  const studentId = useSession()?.id;
  // Kept from the first render: an ended session clears the profile, but the draft must stay.
  const [storageKey] = useState(() => studentId && draftKey(studentId, deliveryId, detail.id));
  const submittedAnswers = getSubmittedAnswers(detail);
  const [answers, setAnswers] = useState(() => ({
    ...submittedAnswers,
    ...(storageKey ? readDraft(storageKey, submittedAt) : {}),
  }));
  const uploads = useSubmissionFiles(deliveryId, detail.id);
  const submit = useSubmitStudentAssignment();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  // State updates too late to stop the second click of a double click.
  const sending = useRef(false);
  const unmounted = useRef(false);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  const hasChanges =
    uploads.hasFiles ||
    detail.items.some(
      ({ id }) => (answers[id] ?? '').trim() !== (submittedAnswers[id] ?? '').trim(),
    );
  const canSend = submission === null || hasChanges;
  const warning = getSubmitWarning(detail);

  const setError = (itemId: string, message: string) => {
    setErrors((current) => ({ ...current, [itemId]: message }));
  };

  const changeAnswer = (itemId: string, value: string) => {
    const next = { ...answers, [itemId]: value };
    setAnswers(next);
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
      const files = await uploads.uploadAll(() => unmounted.current);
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
      if (hasErrorCode(error, API_ERROR_CODE.SUBMISSION_ALREADY_EXISTS)) {
        if (storageKey) removeDraft(storageKey);
        onAlreadySubmitted();
        return;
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

  const handleSubmit = () => {
    if (sending.current || !canSend) return;
    const found = validateSubmission(detail.items, answers, uploads.files);
    setErrors(found);
    const firstInvalid = detail.items.find(({ id }) => found[id]);
    if (firstInvalid) {
      document.getElementById(answerControlId(firstInvalid))?.focus();
      return;
    }
    if (warning) setConfirmOpen(true);
    else void send();
  };

  const renderQuestion = (item: StudentAssignmentItem) => {
    const shared = { item, error: errors[item.id], disabled: isSending };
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
            <p className="text-xs font-semibold text-gray-600">Files you submitted</p>
            <SubmittedFiles deliveryId={deliveryId} assignmentId={detail.id} files={oldFiles} />
          </div>
        )}
      </FileQuestion>
    );
  };

  const verb = submission ? 'Resubmit' : 'Submit';
  const hint = canSend
    ? storageKey && 'Your answers are kept in this tab until you submit.'
    : 'Change an answer to resubmit.';

  return (
    <form
      aria-labelledby="assignment-questions-title"
      className={cardClass}
      onSubmit={(event) => {
        event.preventDefault();
        handleSubmit();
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
      <h2 id="assignment-questions-title" className={sectionTitleClass}>
        Questions
      </h2>
      <ol className="mt-4 grid gap-4">{detail.items.map(renderQuestion)}</ol>

      {failure && <ActionError failure={failure} className="mt-5" />}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p id="submit-hint" className="text-sm text-gray-600">
          {hint}
        </p>
        <Button
          type="submit"
          loading={isSending}
          disabled={!canSend}
          aria-describedby="submit-hint"
        >
          {uploads.isUploading ? 'Uploading…' : isSending ? 'Submitting…' : `${verb} assignment`}
        </Button>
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
