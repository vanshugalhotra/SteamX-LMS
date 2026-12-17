import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AsyncSelect, type AsyncSearchResult } from '@/components/ui/async-select';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { useAssignmentDefaults } from '@/features/admin/assignment-templates/queries';
import { fetchTeacherSubmissionFileDownload } from '../api/api';
import { useGradeTeacherSubmission, useTeacherSubmission } from '../queries';
import { formatSubmissionFileSize } from '../submission-file-size';

function searchGradeLevels(
  search: string,
  levels: { code: string; letter: string }[],
): AsyncSearchResult {
  const query = search.trim().toLowerCase();
  return {
    options: levels
      .filter(
        ({ code, letter }) =>
          code.toLowerCase().includes(query) || letter.toLowerCase().includes(query),
      )
      .map(({ code }) => ({ value: code, label: code })),
    isPending: false,
    isError: false,
  };
}

function formatDate(value: string | null) {
  if (!value) return 'Unknown';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function itemTypeLabel(type: string) {
  if (type === 'TEXT') return 'Text answer';
  if (type === 'SINGLE_CHOICE') return 'Single choice';
  if (type === 'FILE_UPLOAD') return 'File upload';
  return 'Unsupported item';
}

function downloadLinkExpired(expiresAt: string) {
  const timestamp = Date.parse(expiresAt);
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

interface TeacherSubmissionReviewContentProps {
  submissionId?: string;
  position?: number | null;
  total?: number;
  previousSubmissionId?: string | null;
  nextSubmissionId?: string | null;
}

export function TeacherSubmissionReviewContent({
  submissionId: submissionIdProp,
  position,
  total,
  previousSubmissionId,
  nextSubmissionId,
}: TeacherSubmissionReviewContentProps) {
  const { id = '', assignmentId = '', submissionId: routeSubmissionId = '' } = useParams();
  const navigate = useNavigate();
  const submissionId = submissionIdProp ?? routeSubmissionId;
  const submission = useTeacherSubmission(id, assignmentId, submissionId);
  const defaults = useAssignmentDefaults();
  const gradeSubmission = useGradeTeacherSubmission();
  const submittingGrade = useRef(false);
  const [downloadMessage, setDownloadMessage] = useState('');
  const [gradeError, setGradeError] = useState('');
  const [overallLevel, setOverallLevel] = useState('');
  const [rubricLevels, setRubricLevels] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingGrade, setEditingGrade] = useState(false);

  async function downloadFile(fileId: string) {
    setDownloadMessage('');
    try {
      const access = await fetchTeacherSubmissionFileDownload(
        id,
        assignmentId,
        submissionId,
        fileId,
      );
      if (!access.url) {
        setDownloadMessage('The download link was not available. Retry to request a fresh link.');
        return;
      }
      if (downloadLinkExpired(access.expiresAt)) {
        setDownloadMessage('The download link expired. Retry to request a fresh link.');
        return;
      }
      window.open(access.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setDownloadMessage('You are not authorized to download this file.');
      } else if (error instanceof ApiError && error.status === 404) {
        setDownloadMessage('This submitted file could not be found.');
      } else {
        setDownloadMessage(
          getErrorMessage(error, {
            FORBIDDEN: 'You are not authorized to download this file.',
            NOT_FOUND: 'This submitted file could not be found.',
          }),
        );
      }
    }
  }

  let content;
  if (!id || !assignmentId || !submissionId) {
    content = <Alert>Submission not found.</Alert>;
  } else if (submission.isPending) {
    content = (
      <p role="status" aria-label="Loading submission" className="p-8 text-center text-sm">
        Loading submission…
      </p>
    );
  } else if (submission.isError) {
    const status = submission.error instanceof ApiError ? submission.error.status : 0;
    content = (
      <div role="alert" className="space-y-3">
        {gradeError && <Alert>{gradeError}</Alert>}
        <Alert>
          {status === 404
            ? 'Submission not found.'
            : status === 403
              ? "You don't have access to this submission."
              : "We couldn't load this submission. Please try again."}
        </Alert>
        {status !== 404 && status !== 403 && (
          <Button variant="secondary" onClick={() => void submission.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else {
    const detail = submission.data;
    const orderedItems = [...detail.assignment.items].sort((a, b) => a.position - b.position);
    const hasRubric = Array.isArray(detail.assignment.rubric);
    const isAutoGraded =
      !hasRubric &&
      detail.assignment.items.length > 0 &&
      detail.assignment.items.every((item) => item.type === 'SINGLE_CHOICE');
    const effectiveOverallLevel = overallLevel || (detail.submission.grade?.level ?? '');
    const effectiveFeedback = feedback ?? detail.submission.grade?.feedback ?? '';
    const canEditGrade = detail.submission.grade === null || editingGrade;
    const gradeLevels = defaults.data?.gradeLevels ?? [];
    const gradeEditorKey = [
      detail.submission.id,
      detail.submission.grade?.gradedAt ?? 'ungraded',
      detail.submission.grade?.level ?? '',
      detail.submission.grade?.rubricLevels?.join(',') ?? '',
    ].join('-');
    const effectiveRubricLevels =
      rubricLevels.length === (detail.assignment.rubric?.length ?? 0)
        ? rubricLevels
        : (detail.submission.grade?.rubricLevels ??
          Array.from({ length: detail.assignment.rubric?.length ?? 0 }, () => ''));

    async function returnGrade() {
      if (submittingGrade.current || gradeSubmission.isPending) return;
      setGradeError('');
      const feedbackLimit = defaults.data?.limits.feedback.maxLength;
      if (feedbackLimit === undefined) {
        setGradeError('Grade defaults are unavailable. Reload them before grading.');
        return;
      }
      if (effectiveFeedback.length > feedbackLimit) {
        setGradeError(`Feedback must be ${String(feedbackLimit)} characters or fewer.`);
        return;
      }
      const payload = hasRubric
        ? {
            submittedAt: detail.submission.submittedAt,
            rubricLevels: effectiveRubricLevels,
            feedback: effectiveFeedback.trim() ? effectiveFeedback.trim() : null,
          }
        : {
            submittedAt: detail.submission.submittedAt,
            level: effectiveOverallLevel,
            feedback: effectiveFeedback.trim() ? effectiveFeedback.trim() : null,
          };

      if (
        hasRubric &&
        (effectiveRubricLevels.length !== detail.assignment.rubric?.length ||
          effectiveRubricLevels.some((level) => !level))
      ) {
        setGradeError('Select a grade level for every rubric item.');
        return;
      }
      if (!hasRubric && !effectiveOverallLevel) {
        setGradeError('Select an overall grade level.');
        return;
      }

      submittingGrade.current = true;
      try {
        await gradeSubmission.mutateAsync({
          deliveryId: id,
          assignmentId,
          submissionId,
          payload,
        });
        setEditingGrade(false);
        setOverallLevel('');
        setRubricLevels([]);
        setFeedback(null);
      } catch (error) {
        if (hasErrorCode(error, API_ERROR_CODE.SUBMISSION_CHANGED)) {
          await submission.refetch();
          setOverallLevel('');
          setRubricLevels([]);
          setFeedback(null);
          setEditingGrade(false);
          setGradeError(
            'This submission changed while you were grading. It has been refreshed; review it before grading again.',
          );
        } else {
          const fieldErrors = getFieldErrors(error);
          setGradeError(
            Object.values(fieldErrors)[0] ??
              getErrorMessage(error, {
                ASSIGNMENT_AUTO_GRADED:
                  'Multiple-choice assignments are auto-graded and cannot be graded manually.',
                SUBMISSION_GRADE_INVALID: 'The grade is invalid. Review the grade and try again.',
              }),
          );
        }
      } finally {
        submittingGrade.current = false;
      }
    }

    content = (
      <div className="flex h-full min-h-0 flex-col">
        <section
          aria-label="Submission summary"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4 lg:px-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-coral-100 text-sm font-bold text-coral-700"
              >
                {detail.student.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part.charAt(0).toUpperCase())
                  .join('') || '?'}
              </span>
              <div>
                <h2 className="text-base font-semibold text-brand-navy">{detail.student.name}</h2>
                {detail.submission.submittedAt && (
                  <p className="mt-1 text-xs text-gray-600">
                    Submitted {formatDate(detail.submission.submittedAt)}
                    {detail.submission.grade &&
                      ` · Graded ${formatDate(detail.submission.grade.gradedAt)}`}
                    {detail.submission.grade &&
                      ` · ${String(detail.submission.grade.percent)}% · ${detail.submission.grade.level}`}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={detail.submission.state === 'GRADED' ? 'success' : 'warning'}>
                {detail.submission.state === 'GRADED' ? 'Graded' : 'To grade'}
              </Badge>
              {detail.submission.isLate && <Badge variant="danger">Late</Badge>}
              {isAutoGraded && <Badge variant="neutral">Auto-graded</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {previousSubmissionId && (
              <Button
                variant="outline"
                size="sm"
                aria-label="Previous student"
                className="size-9 rounded-full p-0"
                onClick={() => {
                  void navigate(
                    PATHS.teacher.teacherSubmissionDetail(id, assignmentId, previousSubmissionId),
                  );
                }}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
            )}
            {position && total ? (
              <span className="min-w-14 text-center text-xs text-gray-600" aria-live="polite">
                {position} of {total}
              </span>
            ) : null}
            {nextSubmissionId && (
              <Button
                variant="outline"
                size="sm"
                aria-label="Next student"
                className="size-9 rounded-full p-0"
                onClick={() => {
                  void navigate(
                    PATHS.teacher.teacherSubmissionDetail(id, assignmentId, nextSubmissionId),
                  );
                }}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </section>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 lg:p-5">
          <section aria-label="Student answers" className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-navy">Student answers</h2>
            {orderedItems.length ? (
              orderedItems.map((item, index) => {
                const answer = detail.submission.answers.find(
                  (candidate) => candidate.itemId === item.id,
                );
                const selectedOption = item.options.find(
                  (option) => option.id === answer?.selectedOptionId,
                );
                return (
                  <article key={item.id} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          Item {item.position || index + 1}
                        </p>
                        <h3 className="mt-1 text-sm font-semibold text-brand-navy">
                          {item.prompt || 'Untitled item'}
                        </h3>
                      </div>
                      <Badge variant="neutral">{itemTypeLabel(item.type)}</Badge>
                    </div>
                    {item.type === 'TEXT' && (
                      <p className="mt-3 whitespace-pre-wrap rounded-lg border border-teal-100 bg-teal-50 p-3 text-sm text-gray-800">
                        {typeof answer?.answerText === 'string' && answer.answerText
                          ? answer.answerText
                          : 'No text answer submitted.'}
                      </p>
                    )}
                    {item.type === 'SINGLE_CHOICE' && (
                      <div
                        className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
                          selectedOption
                            ? 'border-teal-300 bg-teal-50 text-brand-navy'
                            : 'border-teal-100 bg-teal-50 text-gray-600'
                        }`}
                      >
                        {selectedOption ? (
                          <>
                            <span className="font-medium">{selectedOption.text}</span>
                            <span className="ml-2 text-xs text-gray-600">Student’s answer</span>
                          </>
                        ) : (
                          'No answer selected.'
                        )}
                      </div>
                    )}
                    {item.type === 'FILE_UPLOAD' && (
                      <p className="mt-3 rounded-lg border border-teal-100 bg-teal-50 p-3 text-xs text-gray-600">
                        Review submitted files in the file section below.
                      </p>
                    )}
                    {!(['TEXT', 'SINGLE_CHOICE', 'FILE_UPLOAD'] as string[]).includes(
                      item.type,
                    ) && (
                      <p className="mt-3 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
                        This item type is not supported by the review page.
                      </p>
                    )}
                  </article>
                );
              })
            ) : (
              <p className="rounded-xl bg-gray-50 p-5 text-center text-sm text-gray-600">
                No assignment items are available.
              </p>
            )}
          </section>

          <section aria-label="Submitted files" className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-navy">Submitted files</h2>
            {detail.submission.files.length ? (
              detail.submission.files.map((file) => (
                <article
                  key={file.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 p-4"
                >
                  <div className="min-w-0">
                    <p className="wrap-break-word text-sm font-semibold">
                      {file.filename || 'Unnamed file'}
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      {file.mimeType || 'Unknown MIME type'} ·{' '}
                      {formatSubmissionFileSize(file.sizeBytes)}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void downloadFile(file.id);
                    }}
                  >
                    Download
                  </Button>
                </article>
              ))
            ) : (
              <p className="rounded-xl bg-gray-50 p-5 text-center text-sm text-gray-600">
                No files were submitted.
              </p>
            )}
          </section>

          {downloadMessage && <Alert>{downloadMessage}</Alert>}
          {!isAutoGraded && (
            <section aria-label="Return grade" className="rounded-xl border border-gray-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-brand-navy">
                    {hasRubric ? 'Rubric scores' : 'Overall grade'}
                  </h2>
                  <p className="mt-1 text-xs text-gray-600">
                    {hasRubric
                      ? 'Choose a level for each rubric category.'
                      : 'Choose the overall grade level for this submission.'}
                  </p>
                </div>
                {detail.submission.grade && (
                  <Badge variant="success">
                    {String(detail.submission.grade.percent)}% · {detail.submission.grade.level}
                  </Badge>
                )}
              </div>
              {hasRubric ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {(detail.assignment.rubric ?? []).map((item, index) => (
                    <label
                      key={`${item.name}-${String(index)}`}
                      className="grid content-start gap-1 text-xs font-semibold"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span>{item.name}</span>
                        <span
                          aria-label={
                            effectiveRubricLevels[index]
                              ? `Score: level ${effectiveRubricLevels[index]}`
                              : 'Not scored'
                          }
                          className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800"
                        >
                          {effectiveRubricLevels[index]
                            ? `Level ${effectiveRubricLevels[index]}`
                            : 'Not scored'}
                        </span>
                      </span>
                      {item.description && (
                        <span className="text-xs font-normal text-gray-600">
                          {item.description}
                        </span>
                      )}
                      <AsyncSelect
                        key={`${gradeEditorKey}-${String(index)}`}
                        aria-label={`Grade level for ${item.name}`}
                        disabled={!canEditGrade || defaults.isPending || defaults.isError}
                        value={effectiveRubricLevels[index] ?? ''}
                        initialLabel={effectiveRubricLevels[index] ?? ''}
                        placeholder="Select level"
                        useSearch={(search) => searchGradeLevels(search, gradeLevels)}
                        onChange={(level) => {
                          const next = [...effectiveRubricLevels];
                          next[index] = level;
                          setRubricLevels(next);
                        }}
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <label className="mt-4 grid max-w-xs gap-1 text-xs font-semibold">
                  Overall level
                  <AsyncSelect
                    key={gradeEditorKey}
                    aria-label="Overall grade level"
                    disabled={!canEditGrade || defaults.isPending || defaults.isError}
                    value={effectiveOverallLevel}
                    initialLabel={effectiveOverallLevel}
                    placeholder="Select level"
                    useSearch={(search) => searchGradeLevels(search, gradeLevels)}
                    onChange={(level) => {
                      setOverallLevel(level);
                    }}
                  />
                </label>
              )}
              <label className="mt-4 grid gap-1 text-xs font-semibold">
                Overall feedback (optional)
                <textarea
                  rows={3}
                  disabled={!canEditGrade}
                  maxLength={defaults.data?.limits.feedback.maxLength}
                  value={effectiveFeedback}
                  onChange={(event) => {
                    setFeedback(event.target.value);
                  }}
                  placeholder="A short note students will see with their grade"
                  className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-normal disabled:bg-gray-50"
                />
              </label>
              {defaults.isPending && (
                <p role="status" className="mt-3 text-xs text-gray-600">
                  Loading grade defaults…
                </p>
              )}
              {defaults.isError && (
                <div className="mt-3 space-y-2" role="alert">
                  <Alert>We couldn&apos;t load grade defaults.</Alert>
                  <Button variant="secondary" size="sm" onClick={() => void defaults.refetch()}>
                    Retry grade defaults
                  </Button>
                </div>
              )}
              {gradeError && <Alert className="mt-3">{gradeError}</Alert>}
            </section>
          )}
        </div>
        {!isAutoGraded && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-4 py-3 lg:px-5">
            <p className="text-xs text-gray-600" aria-live="polite">
              {detail.submission.grade
                ? `Grade returned ${formatDate(detail.submission.grade.gradedAt)}`
                : 'Unsaved changes'}
              {' · Draft saving is not available.'}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled
                title="Draft saving is not supported by the current API."
              >
                Save draft
              </Button>
              {detail.submission.grade && !editingGrade ? (
                <Button
                  variant="brand"
                  size="sm"
                  onClick={() => {
                    setEditingGrade(true);
                  }}
                >
                  Edit grade
                </Button>
              ) : (
                <Button
                  variant="brand"
                  size="sm"
                  disabled={
                    gradeSubmission.isPending ||
                    defaults.isPending ||
                    defaults.isError ||
                    !detail.submission.submittedAt
                  }
                  onClick={() => {
                    void returnGrade();
                  }}
                >
                  {gradeSubmission.isPending
                    ? 'Returning…'
                    : detail.submission.grade
                      ? 'Update grade'
                      : 'Return grade'}
                </Button>
              )}
            </div>
          </footer>
        )}
      </div>
    );
  }

  return content;
}

export function TeacherSubmissionDetailPage() {
  const { id = '', assignmentId = '' } = useParams();
  return (
    <FormPageLayout
      title="Submission review"
      subtitle="Student submission"
      backTo={PATHS.teacher.deliveryAssignmentSubmissions(id, assignmentId)}
      backLabel="Submissions"
      className="max-w-5xl"
    >
      <TeacherSubmissionReviewContent />
    </FormPageLayout>
  );
}
