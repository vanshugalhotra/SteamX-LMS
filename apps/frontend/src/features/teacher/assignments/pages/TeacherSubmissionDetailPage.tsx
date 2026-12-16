import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { getErrorMessage } from '@/lib/api-errors';
import { fetchTeacherSubmissionFileDownload } from '../api/api';
import { useGradeTeacherSubmission, useTeacherSubmission } from '../queries';
import { formatSubmissionFileSize } from '../submission-file-size';

function formatDate(value: string | null) {
  if (!value) return 'Unknown';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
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
  const gradeSubmission = useGradeTeacherSubmission();
  const [downloadMessage, setDownloadMessage] = useState('');
  const [gradeError, setGradeError] = useState('');
  const [overallLevel, setOverallLevel] = useState('');
  const [rubricLevels, setRubricLevels] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');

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
      detail.assignment.items.length > 0 &&
      detail.assignment.items.every((item) => item.type === 'SINGLE_CHOICE');
    const effectiveOverallLevel = overallLevel || (detail.submission.grade?.level ?? '');
    const effectiveFeedback = feedback || (detail.submission.grade?.feedback ?? '');
    const effectiveRubricLevels =
      rubricLevels.length === (detail.assignment.rubric?.length ?? 0)
        ? rubricLevels
        : (detail.submission.grade?.rubricLevels ?? []);

    async function returnGrade() {
      setGradeError('');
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

      if (hasRubric && effectiveRubricLevels.length !== detail.assignment.rubric?.length) {
        setGradeError('Select a grade level for every rubric item.');
        return;
      }
      if (!hasRubric && !effectiveOverallLevel) {
        setGradeError('Select an overall grade level.');
        return;
      }

      try {
        await gradeSubmission.mutateAsync({
          deliveryId: id,
          assignmentId,
          submissionId,
          payload,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          setGradeError('The submission changed or this assignment is graded automatically.');
        } else if (error instanceof ApiError && error.status === 403) {
          setGradeError('You are not authorized to grade this submission.');
        } else {
          setGradeError(getErrorMessage(error));
        }
      }
    }

    content = (
      <div className="space-y-5">
        <section aria-label="Submission summary" className="rounded-2xl border border-gray-200 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gray-600">{detail.assignment.title}</p>
              <h2 className="mt-1 text-lg font-semibold">{detail.student.name}</h2>
              {detail.submission.submittedAt && (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-gray-600">
                  <span aria-hidden="true">◷</span>
                  Submitted {formatDate(detail.submission.submittedAt)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {detail.submission.isLate && <Badge variant="danger">Late</Badge>}
              {previousSubmissionId && (
                <Button
                  variant="secondary"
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
                  variant="secondary"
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
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Submitted</dt>
              <dd className="mt-1 text-xs font-semibold">
                {formatDate(detail.submission.submittedAt)}
              </dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Graded</dt>
              <dd className="mt-1 text-xs font-semibold">
                {detail.submission.grade
                  ? formatDate(detail.submission.grade.gradedAt)
                  : 'Not graded'}
              </dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Grade</dt>
              <dd className="mt-1 text-xs font-semibold">
                {detail.submission.grade
                  ? `${String(detail.submission.grade.percent)}% · ${detail.submission.grade.level} · ${detail.submission.grade.letter}`
                  : 'Not graded'}
              </dd>
            </div>
          </dl>
        </section>

        <section aria-label="Student answers" className="space-y-3">
          <h2 className="text-sm font-semibold">Student answers</h2>
          {orderedItems.length ? (
            orderedItems.map((item, index) => {
              const answer = detail.submission.answers.find(
                (candidate) => candidate.itemId === item.id,
              );
              return (
                <article key={item.id} className="rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                        Item {item.position || index + 1}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold">
                        {item.prompt || 'Untitled item'}
                      </h3>
                    </div>
                    <Badge variant="neutral">{itemTypeLabel(item.type)}</Badge>
                  </div>
                  {item.type === 'TEXT' && (
                    <p className="mt-3 whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm text-gray-800">
                      {typeof answer?.answerText === 'string' && answer.answerText
                        ? answer.answerText
                        : 'No text answer submitted.'}
                    </p>
                  )}
                  {item.type === 'SINGLE_CHOICE' && (
                    <div className="mt-3 space-y-2">
                      {[...item.options]
                        .sort((a, b) => a.position - b.position)
                        .map((option) => {
                          const selected = answer?.selectedOptionId === option.id;
                          return (
                            <div
                              key={option.id}
                              className={`rounded-lg border px-3 py-2 text-sm ${
                                selected
                                  ? 'border-coral-300 bg-coral-50 text-brand-navy'
                                  : 'border-gray-200 bg-white text-gray-800'
                              }`}
                            >
                              {option.text}
                              {selected && (
                                <span className="ml-2 text-xs font-semibold text-coral-700">
                                  Student’s answer
                                </span>
                              )}
                            </div>
                          );
                        })}
                      {!answer?.selectedOptionId && (
                        <p className="text-xs text-gray-600">No answer selected.</p>
                      )}
                    </div>
                  )}
                  {item.type === 'SINGLE_CHOICE' && isAutoGraded && detail.submission.grade && (
                    <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-700">
                      <span aria-hidden="true">✓</span>
                      Scored automatically
                    </p>
                  )}
                  {item.type === 'FILE_UPLOAD' && (
                    <p className="mt-3 text-xs text-gray-600">
                      Review submitted files in the file section below.
                    </p>
                  )}
                  {!(['TEXT', 'SINGLE_CHOICE', 'FILE_UPLOAD'] as string[]).includes(item.type) && (
                    <p className="mt-3 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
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
          <h2 className="text-sm font-semibold">Submitted files</h2>
          {detail.submission.files.length ? (
            detail.submission.files.map((file) => (
              <article
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 p-4"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">
                    {file.filename || 'Unnamed file'}
                  </p>
                  <p className="mt-1 text-xs text-gray-600">
                    {file.mimeType || 'Unknown MIME type'} ·{' '}
                    {formatSubmissionFileSize(file.sizeBytes)}
                  </p>
                </div>
                <Button
                  variant="secondary"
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
          <section aria-label="Return grade" className="rounded-2xl border border-gray-200 p-4">
            <h2 className="text-sm font-semibold">Grade</h2>
            {hasRubric ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(detail.assignment.rubric ?? []).map((item, index) => (
                  <label
                    key={`${item.name}-${String(index)}`}
                    className="grid gap-1 text-xs font-semibold"
                  >
                    {item.name}
                    <Select
                      className="w-full"
                      value={effectiveRubricLevels[index] ?? ''}
                      onChange={(event) => {
                        const next = [...effectiveRubricLevels];
                        next[index] = event.target.value;
                        setRubricLevels(next);
                      }}
                    >
                      <option value="">Select level</option>
                      {[
                        '4+',
                        '4',
                        '4-',
                        '3+',
                        '3',
                        '3-',
                        '2+',
                        '2',
                        '2-',
                        '1+',
                        '1',
                        '1-',
                        'R',
                      ].map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </Select>
                  </label>
                ))}
              </div>
            ) : (
              <label className="mt-3 grid max-w-xs gap-1 text-xs font-semibold">
                Overall level
                <Select
                  className="w-full"
                  value={effectiveOverallLevel}
                  onChange={(event) => {
                    setOverallLevel(event.target.value);
                  }}
                >
                  <option value="">Select level</option>
                  {['4+', '4', '4-', '3+', '3', '3-', '2+', '2', '2-', '1+', '1', '1-', 'R'].map(
                    (level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ),
                  )}
                </Select>
              </label>
            )}
            <label className="mt-3 grid gap-1 text-xs font-semibold">
              Overall feedback (optional)
              <textarea
                rows={3}
                value={effectiveFeedback}
                onChange={(event) => {
                  setFeedback(event.target.value);
                }}
                placeholder="A short note students will see with their grade"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-normal"
              />
            </label>
            {gradeError && <Alert className="mt-3">{gradeError}</Alert>}
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-gray-600" aria-live="polite">
                Unsaved changes
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setGradeError('Draft saved for this session.');
                  }}
                >
                  Save draft
                </Button>
                <Button
                  variant="brand"
                  size="sm"
                  disabled={gradeSubmission.isPending}
                  onClick={() => {
                    void returnGrade();
                  }}
                >
                  {gradeSubmission.isPending ? 'Returning…' : 'Return grade'}
                </Button>
              </div>
            </div>
          </section>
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
