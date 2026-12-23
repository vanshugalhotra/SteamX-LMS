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
import {
  fetchStudentAssignment,
  fetchStudentSubmissionFileDownload,
  initializeStudentSubmissionUpload,
} from '../api/api';
import { putSubmissionFile, SubmissionFilePutError } from '../api/put-submission-file';
import {
  fileUploadConfig,
  textMaxLength,
  validateStudentFile,
  allowedTypesLabel,
  formatFileSize,
} from '../submission-validation';

const HTML_TAG_PATTERN = /<\/?[a-z][^>]*>/i;

interface StudentAssignmentSubmissionFormProps {
  deliveryId: string;
  detail: StudentAssignmentDetail;
}

type FileUploadStatus = 'selected' | 'uploading' | 'succeeded' | 'failed';

interface AssignmentFileState {
  id: string;
  file: File;
  status: FileUploadStatus;
  pendingKey?: string;
  progress: number;
  error?: string;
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
  const [fileStates, setFileStates] = useState<Record<string, AssignmentFileState[]>>({});
  const [fileValidationErrors, setFileValidationErrors] = useState<Record<string, string>>({});
  const [uploadMessage, setUploadMessage] = useState('');
  const [downloadMessage, setDownloadMessage] = useState('');
  const submitStartedRef = useRef(false);
  const fileIdCounter = useRef(0);

  const canSubmit = detail.items.length > 0 && detail.canSubmit;

  function validatePayload(requireUploadedFiles = false): StudentSubmissionPayload | null {
    const errors: Record<string, string> = {};
    const payloadAnswers: StudentSubmissionAnswerPayload[] = [];
    const payloadFiles: { itemId: string; files: { pendingKey: string; filename: string }[] }[] =
      [];
    const fileErrors: Record<string, string> = {};
    const knownItemIds = new Set(detail.items.map((item) => item.id));
    const answerItemCount = detail.items.filter(
      (item) => item.type === 'TEXT' || item.type === 'SINGLE_CHOICE',
    ).length;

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
      } else if (item.type === 'SINGLE_CHOICE') {
        const option = item.options.find((candidate) => candidate.id === value);
        if (!value || !option) {
          errors[item.id] = 'Select one option.';
        } else {
          payloadAnswers.push({ itemId: item.id, selectedOptionId: option.id });
        }
      }
    }

    for (const item of detail.items) {
      if (item.type !== 'FILE_UPLOAD') continue;
      const config = fileUploadConfig(item.config);
      if (!config) {
        fileErrors[item.id] = 'This file-upload item is misconfigured. Contact your instructor.';
        continue;
      }
      const states = fileStates[item.id] ?? [];
      const succeeded = states.filter((state) => state.status === 'succeeded' && state.pendingKey);
      if (states.length === 0) {
        fileErrors[item.id] = 'Select at least one file for this item.';
      } else if (states.length > config.maxFiles) {
        fileErrors[item.id] =
          `Select no more than ${String(config.maxFiles)} file${config.maxFiles === 1 ? '' : 's'} for this item.`;
      } else if (requireUploadedFiles && succeeded.length !== states.length) {
        fileErrors[item.id] = 'Upload every selected file successfully before submitting.';
      } else {
        payloadFiles.push({
          itemId: item.id,
          files: succeeded.flatMap((state) =>
            state.pendingKey ? [{ pendingKey: state.pendingKey, filename: state.file.name }] : [],
          ),
        });
      }
    }

    if (payloadAnswers.length !== answerItemCount) {
      setValidationErrors(errors);
      setFileValidationErrors(fileErrors);
      return null;
    }

    if (Object.keys(fileErrors).length > 0) {
      setValidationErrors(errors);
      setFileValidationErrors(fileErrors);
      return null;
    }

    setValidationErrors({});
    setFileValidationErrors({});
    return { answers: payloadAnswers, ...(payloadFiles.length > 0 ? { files: payloadFiles } : {}) };
  }

  async function executeSubmission(payload: StudentSubmissionPayload) {
    if (submitStartedRef.current || submission.isPending) return;
    submitStartedRef.current = true;
    setSuccessMessage('');
    setUploadMessage('');
    setDownloadMessage('');

    try {
      const latest = await fetchStudentAssignment(deliveryId, detail.id);
      if (latest.submission && !latest.allowResubmission) {
        setUploadMessage(
          'A submission already exists. Refresh and review the submitted assignment instead of submitting again.',
        );
        submitStartedRef.current = false;
        return;
      }
    } catch (error) {
      setUploadMessage(
        error instanceof Error
          ? `We could not verify the latest submission before retrying. ${getErrorMessage(error)}`
          : 'We could not verify the latest submission before retrying.',
      );
      submitStartedRef.current = false;
      return;
    }

    submission.mutate(
      { deliveryId, assignmentId: detail.id, payload },
      {
        onSuccess: () => {
          setConfirmOpen(false);
          setSuccessMessage(
            detail.submission ? 'Your submission was resubmitted.' : 'Assignment submitted.',
          );
          setUploadMessage('');
        },
        onSettled: () => {
          submitStartedRef.current = false;
        },
      },
    );
  }

  function submit(payload: StudentSubmissionPayload) {
    void executeSubmission(payload);
  }

  function handleFilesSelected(itemId: string, selectedFiles: FileList | null) {
    if (!selectedFiles) return;
    const item = detail.items.find((candidate) => candidate.id === itemId);
    if (!item) return;
    const config = fileUploadConfig(item.config);
    if (!config) {
      setFileValidationErrors((current) => ({
        ...current,
        [itemId]: 'This file-upload item is misconfigured. Contact your instructor.',
      }));
      return;
    }

    const current = fileStates[itemId] ?? [];
    const incoming = Array.from(selectedFiles);
    const combined = [...current, ...incoming];
    if (combined.length > config.maxFiles) {
      setFileValidationErrors((currentErrors) => ({
        ...currentErrors,
        [itemId]: `Select no more than ${String(config.maxFiles)} file${config.maxFiles === 1 ? '' : 's'} for this item.`,
      }));
      return;
    }

    const accepted: AssignmentFileState[] = [];
    const errors: string[] = [];
    for (const file of incoming) {
      const error = validateStudentFile(file, config);
      if (error) {
        errors.push(`${file.name}: ${error}`);
      } else {
        accepted.push({
          id: `file-${String(++fileIdCounter.current)}`,
          file,
          status: 'selected',
          progress: 0,
        });
      }
    }
    setFileStates((states) => ({ ...states, [itemId]: [...current, ...accepted] }));
    setFileValidationErrors((currentErrors) => ({
      ...currentErrors,
      [itemId]: errors[0] ?? '',
    }));
  }

  async function uploadFiles() {
    for (const item of detail.items) {
      if (item.type !== 'FILE_UPLOAD') continue;
      const states = fileStates[item.id] ?? [];
      for (const state of states) {
        if (state.status === 'succeeded') continue;
        try {
          setFileStates((current) => ({
            ...current,
            [item.id]: (current[item.id] ?? []).map((candidate) =>
              candidate.id === state.id
                ? { ...candidate, status: 'uploading', progress: 0, error: undefined }
                : candidate,
            ),
          }));
          const instructions = await initializeStudentSubmissionUpload(
            deliveryId,
            detail.id,
            item.id,
            {
              filename: state.file.name,
              mimeType: state.file.type.trim().toLowerCase(),
              sizeBytes: state.file.size,
            },
          );
          const expiresAt = Date.parse(instructions.expiresAt);
          if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
            throw new SubmissionFilePutError(
              'The upload link is invalid or expired. Retry to request a fresh link.',
            );
          }
          const task = putSubmissionFile(instructions, state.file, (progress) => {
            setFileStates((current) => ({
              ...current,
              [item.id]: (current[item.id] ?? []).map((candidate) =>
                candidate.id === state.id ? { ...candidate, progress } : candidate,
              ),
            }));
          });
          await task.promise;
          setFileStates((current) => ({
            ...current,
            [item.id]: (current[item.id] ?? []).map((candidate) =>
              candidate.id === state.id
                ? {
                    ...candidate,
                    status: 'succeeded',
                    progress: 100,
                    pendingKey: instructions.pendingKey,
                  }
                : candidate,
            ),
          }));
        } catch (error) {
          const message =
            error instanceof SubmissionFilePutError
              ? error.status
                ? 'The upload failed. Retry this file.'
                : 'The upload could not be completed. Check your connection and retry this file.'
              : getErrorMessage(error, {
                  SUBMISSION_UPLOAD_NOT_COMPLETE: 'The upload is not complete. Retry this file.',
                });
          setFileStates((current) => ({
            ...current,
            [item.id]: (current[item.id] ?? []).map((candidate) =>
              candidate.id === state.id
                ? { ...candidate, status: 'failed', progress: 0, error: message }
                : candidate,
            ),
          }));
          setUploadMessage(`${state.file.name}: ${message}`);
          return false;
        }
      }
    }
    return true;
  }

  async function requestSubmitWithUploads() {
    if (submitStartedRef.current || submission.isPending || !canSubmit) return;
    const payload = validatePayload();
    if (!payload) return;
    if (detail.submission?.state === 'GRADED' && detail.allowResubmission) {
      setConfirmOpen(true);
      return;
    }
    submitStartedRef.current = true;
    setUploadMessage('');
    setSuccessMessage('');
    try {
      const latest = await fetchStudentAssignment(deliveryId, detail.id);
      if (latest.submission && !latest.allowResubmission) {
        setUploadMessage(
          'A submission already exists. Refresh and review the submitted assignment instead of submitting again.',
        );
        return;
      }
    } catch (error) {
      setUploadMessage(
        `We could not verify the latest submission before retrying. ${getErrorMessage(error)}`,
      );
      return;
    } finally {
      submitStartedRef.current = false;
    }

    const hasFileItems = detail.items.some((item) => item.type === 'FILE_UPLOAD');
    if (hasFileItems) {
      submitStartedRef.current = true;
      const uploaded = await uploadFiles();
      submitStartedRef.current = false;
      if (!uploaded) return;
      const retryPayload = validatePayload(true);
      if (!retryPayload) return;
      submit(retryPayload);
      return;
    }
    submit(payload);
  }

  async function downloadSubmittedFile(fileId: string) {
    setDownloadMessage('');
    try {
      const access = await fetchStudentSubmissionFileDownload(deliveryId, detail.id, fileId);
      if (!access.url) {
        setDownloadMessage('The download link was not available. Retry to request a fresh link.');
        return;
      }
      window.open(access.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setDownloadMessage(
        getErrorMessage(error, {
          FORBIDDEN: 'You are not authorized to download this file.',
          NOT_FOUND: 'This submitted file could not be found.',
        }),
      );
    }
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
  const isUploading = Object.values(fileStates).some((states) =>
    states.some((state) => state.status === 'uploading'),
  );
  const overallPending = submission.isPending || isUploading;

  return (
    <form
      className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        void requestSubmitWithUploads();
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
      {uploadMessage ? <Alert className="mt-4">{uploadMessage}</Alert> : null}
      {downloadMessage ? <Alert className="mt-4">{downloadMessage}</Alert> : null}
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

          if (item.type === 'FILE_UPLOAD') {
            const config = fileUploadConfig(item.config);
            const states = fileStates[item.id] ?? [];
            const error = fileValidationErrors[item.id];
            const submittedFiles =
              detail.submission?.files.filter((file) => file.itemId === item.id) ?? [];
            return (
              <li key={item.id} className="rounded-2xl border border-gray-200 p-4 sm:p-5">
                <label htmlFor={`files-${item.id}`} className="text-sm font-semibold">
                  {item.position}. {item.prompt}
                </label>
                {config ? (
                  <p className="mt-1 text-xs text-gray-500">
                    File upload · Required · Up to {config.maxFiles} file
                    {config.maxFiles === 1 ? '' : 's'} · {allowedTypesLabel(config.allowedTypes)} ·{' '}
                    {formatFileSize(Math.min(config.maxSizeMb * 1024 * 1024, 25 * 1024 * 1024))}{' '}
                    each
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-danger">
                    This file-upload item is misconfigured.
                  </p>
                )}
                <input
                  id={`files-${item.id}`}
                  type="file"
                  multiple={Boolean(config && config.maxFiles > 1)}
                  disabled={!canSubmit || submission.isPending || !config}
                  accept={
                    config
                      ? [
                          config.allowedTypes.includes('PDF') ? '.pdf,application/pdf' : '',
                          config.allowedTypes.includes('IMAGE')
                            ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
                            : '',
                        ]
                          .filter(Boolean)
                          .join(',')
                      : undefined
                  }
                  onChange={(event) => {
                    handleFilesSelected(item.id, event.target.files);
                    event.target.value = '';
                  }}
                  className="mt-3 block w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-navy file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
                {states.length > 0 ? (
                  <ul className="mt-3 grid gap-2">
                    {states.map((state) => (
                      <li
                        key={state.id}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-medium">{state.file.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-600">
                              {state.status === 'selected'
                                ? 'Pending upload'
                                : state.status === 'uploading'
                                  ? `Uploading ${String(state.progress)}%`
                                  : state.status === 'succeeded'
                                    ? 'Uploaded'
                                    : 'Upload failed'}
                            </span>
                            {state.status !== 'uploading' ? (
                              <button
                                type="button"
                                className="text-xs font-semibold text-danger hover:underline"
                                onClick={() => {
                                  setFileStates((current) => ({
                                    ...current,
                                    [item.id]: (current[item.id] ?? []).filter(
                                      (candidate) => candidate.id !== state.id,
                                    ),
                                  }));
                                  setFileValidationErrors((current) => ({
                                    ...current,
                                    [item.id]: '',
                                  }));
                                }}
                              >
                                Remove
                              </button>
                            ) : null}
                          </div>
                        </div>
                        {state.error ? (
                          <p role="alert" className="mt-1 text-xs text-danger">
                            {state.error}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {submittedFiles.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-gray-600">
                      Previously submitted files
                    </p>
                    <ul className="mt-2 grid gap-2">
                      {submittedFiles.map((file) => (
                        <li key={file.id}>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void downloadSubmittedFile(file.id)}
                          >
                            Download {file.filename}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {error ? (
                  <p role="alert" className="mt-2 text-sm text-danger">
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
        <Button type="submit" disabled={!canSubmit || overallPending}>
          {isUploading
            ? 'Uploading…'
            : submission.isPending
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
        pending={overallPending}
        pendingLabel={isUploading ? 'Uploading…' : 'Resubmitting…'}
        onCancel={() => {
          setConfirmOpen(false);
        }}
        onConfirm={() => {
          const payload = validatePayload();
          if (!payload) return;
          void (async () => {
            submitStartedRef.current = true;
            const uploaded = await uploadFiles();
            submitStartedRef.current = false;
            if (!uploaded) return;
            const retryPayload = validatePayload(true);
            if (retryPayload) submit(retryPayload);
          })();
        }}
      />
    </form>
  );
}
