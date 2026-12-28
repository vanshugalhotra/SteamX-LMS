/** One student's answers with the grade form. Give it the submission id as key. */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { RecordError } from '@/components/ui/record-error';
import { Textarea } from '@/components/ui/textarea';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { API_ERROR_CODE, getFieldErrors, getLoadError, hasErrorCode } from '@/lib/api-errors';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { formatGrade } from '../model/roster';
import type { DeliveryAssignmentItem, TeacherSubmissionDetail } from '../model/types';
import { useGradeTeacherSubmission, useTeacherSubmission } from '../queries';
import { GradeLevelPicker } from './GradeLevelPicker';
import { SubmissionAnswers } from './SubmissionAnswers';

/** What the teacher changed. Fields left out still show the saved grade. */
interface GradeDraft {
  level?: string;
  rubricLevels?: string[];
  feedback?: string;
}

interface SubmissionReviewProps {
  deliveryId: string;
  assignmentId: string;
  submissionId: string;
  assignmentItems: DeliveryAssignmentItem[] | undefined;
  /** The delivery is inactive or without a subscription. The page explains it. */
  blocked: boolean;
  /** Place in the student list, e.g. "2 of 5". Left out when the student isn't in it. */
  position?: string;
  previousId: string | null;
  nextId: string | null;
  nextToGradeId: string | null;
  onOpen: (submissionId: string, options?: { discardChanges: boolean }) => void;
}

export function SubmissionReview(props: SubmissionReviewProps) {
  const { deliveryId, assignmentId, submissionId } = props;
  const submission = useTeacherSubmission(deliveryId, assignmentId, submissionId);

  const loadError = getLoadError(submission);
  if (loadError) {
    return (
      <RecordError
        resource="Submission"
        error={loadError}
        backTo={PATHS.teacher.deliveryAssignmentSubmissions(deliveryId, assignmentId)}
        backLabel="Back to submissions"
        onRetry={() => void submission.refetch()}
      />
    );
  }
  if (!submission.data) {
    return (
      <p role="status" aria-label="Loading submission" className="p-8 text-center text-sm">
        Loading submission…
      </p>
    );
  }
  return (
    <LoadedReview
      {...props}
      detail={submission.data}
      onRefresh={async () => {
        await submission.refetch();
      }}
    />
  );
}

function LoadedReview({
  deliveryId,
  assignmentId,
  submissionId,
  assignmentItems,
  blocked,
  position,
  previousId,
  nextId,
  nextToGradeId,
  onOpen,
  detail,
  onRefresh,
}: SubmissionReviewProps & { detail: TeacherSubmissionDetail; onRefresh: () => Promise<void> }) {
  const { assignment, student, submission } = detail;
  const { grade } = submission;
  const defaults = useAssignmentDefaults();
  const gradeSubmission = useGradeTeacherSubmission();
  const [draft, setDraft] = useState<GradeDraft>({});
  const [editingGrade, setEditingGrade] = useState(false);
  const [gradeError, setGradeError] = useState<ActionFailure | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { rubric } = assignment;
  const isAutoGraded =
    !rubric &&
    assignment.items.length > 0 &&
    assignment.items.every((item) => item.type === 'SINGLE_CHOICE');
  const isResultClosed = assignment.dueAt !== null && new Date(assignment.dueAt) > new Date();
  const level = draft.level ?? grade?.level ?? '';
  const rubricLevels = draft.rubricLevels ?? grade?.rubricLevels ?? rubric?.map(() => '') ?? [];
  const feedback = draft.feedback ?? grade?.feedback ?? '';
  const isDirty =
    (!rubric && level !== (grade?.level ?? '')) ||
    rubricLevels.some((code, index) => code !== (grade?.rubricLevels?.[index] ?? '')) ||
    feedback !== (grade?.feedback ?? '');
  const canEdit = !blocked && (grade === null || editingGrade);
  const goesToNext = grade === null && nextToGradeId !== null;

  const resetForm = () => {
    setDraft({});
    setEditingGrade(false);
  };

  const returnGrade = async () => {
    if (saving.current) return;
    setGradeError(null);
    if (rubric ? rubricLevels.some((code) => !code) : !level) {
      setGradeError(rubric ? 'Select a level for every rubric category.' : 'Select a grade level.');
      return;
    }
    saving.current = true;
    try {
      await gradeSubmission.mutateAsync({
        deliveryId,
        assignmentId,
        submissionId,
        payload: {
          submittedAt: submission.submittedAt,
          ...(rubric ? { rubricLevels } : { level }),
          feedback: feedback.trim() || null,
        },
      });
      toast.success(`Grade returned to ${student.name}`);
      // The teacher may have opened another student while this was saving.
      if (!mounted.current) return;
      resetForm();
      if (goesToNext) onOpen(nextToGradeId, { discardChanges: true });
    } catch (error) {
      if (!mounted.current) {
        toastError(error, undefined, { context: `The grade for ${student.name} was not saved.` });
      } else if (hasErrorCode(error, API_ERROR_CODE.SUBMISSION_CHANGED)) {
        await onRefresh();
        // The levels belong to the old answers. Written feedback can often be reused.
        setDraft({ feedback: draft.feedback });
        setGradeError(
          'This submission changed while you were grading. It has been refreshed; review it before grading again.',
        );
      } else {
        setGradeError(Object.values(getFieldErrors(error))[0] ?? { error });
      }
    } finally {
      saving.current = false;
    }
  };

  let status = grade ? `Grade returned ${formatDateTime(grade.gradedAt)}` : 'Not graded yet';
  if (isDirty) status = 'Unsaved changes';

  const pickerProps = {
    levels: defaults.data?.gradeLevels ?? [],
    disabled: !canEdit || gradeSubmission.isPending,
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <UnsavedChangesGuard when={isDirty} />
      <section
        aria-label="Submission summary"
        className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4 lg:px-6"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-brand-navy">{student.name}</h2>
            <Badge variant={submission.state === 'GRADED' ? 'success' : 'warning'}>
              {submission.state === 'GRADED' ? 'Graded' : 'To grade'}
            </Badge>
            {submission.isLate && <Badge variant="danger">Late</Badge>}
            {isAutoGraded && <Badge variant="neutral">Auto-graded</Badge>}
          </div>
          <p className="mt-1 text-xs text-gray-600">
            {student.steamxId} · Submitted {formatDateTime(submission.submittedAt)}
          </p>
          {grade && <p className="mt-1 text-sm font-semibold">{formatGrade(grade)}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous student"
            className="size-9 rounded-full p-0"
            disabled={previousId === null}
            onClick={() => {
              if (previousId) onOpen(previousId);
            }}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          {position && (
            <span className="min-w-14 text-center text-xs text-gray-600" aria-live="polite">
              {position}
            </span>
          )}
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next student"
            className="size-9 rounded-full p-0"
            disabled={nextId === null}
            onClick={() => {
              if (nextId) onOpen(nextId);
            }}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 lg:p-5">
        {isAutoGraded && isResultClosed && (
          <p className="text-sm text-muted-foreground">
            Graded automatically. Students see their result after the due date.
          </p>
        )}
        <SubmissionAnswers
          deliveryId={deliveryId}
          detail={detail}
          assignmentItems={assignmentItems}
        />
        {!isAutoGraded && (
          <section aria-label="Grade" className="space-y-4 rounded-xl border border-gray-200 p-4">
            {rubric ? (
              rubric.map((category, index) => (
                <GradeLevelPicker
                  key={index}
                  {...pickerProps}
                  label={category.name}
                  description={category.description}
                  value={rubricLevels[index] ?? ''}
                  onChange={(code) => {
                    setDraft({
                      ...draft,
                      rubricLevels: rubricLevels.map((current, i) =>
                        i === index ? code : current,
                      ),
                    });
                  }}
                />
              ))
            ) : (
              <GradeLevelPicker
                {...pickerProps}
                label="Overall grade"
                value={level}
                onChange={(code) => {
                  setDraft({ ...draft, level: code });
                }}
              />
            )}
            {defaults.isPending && (
              <p role="status" className="text-xs text-gray-600">
                Loading grade levels…
              </p>
            )}
            {defaults.isError && (
              <Alert
                action={
                  <Button variant="secondary" size="sm" onClick={() => void defaults.refetch()}>
                    Retry
                  </Button>
                }
              >
                We couldn&apos;t load the grade levels.
              </Alert>
            )}
            <FormField label="Overall feedback (optional)">
              {(aria) => (
                <Textarea
                  {...aria}
                  rows={3}
                  disabled={pickerProps.disabled}
                  maxLength={defaults.data?.limits.feedback.maxLength}
                  value={feedback}
                  placeholder="A short note students will see with their grade"
                  onChange={(event) => {
                    setDraft({ ...draft, feedback: event.target.value });
                  }}
                />
              )}
            </FormField>
            {gradeError && <ActionError failure={gradeError} />}
          </section>
        )}
      </div>
      {!isAutoGraded && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-4 py-3 lg:px-5">
          <p className="text-xs text-gray-600" aria-live="polite">
            {status}
          </p>
          {grade && !editingGrade ? (
            <Button
              variant="brand"
              size="sm"
              disabled={blocked}
              onClick={() => {
                setEditingGrade(true);
              }}
            >
              Edit grade
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-gray-600">{student.name} sees this straight away.</span>
              <Button
                variant="brand"
                size="sm"
                disabled={blocked || gradeSubmission.isPending || !defaults.data}
                onClick={() => void returnGrade()}
              >
                {gradeSubmission.isPending
                  ? 'Returning…'
                  : grade
                    ? 'Update grade'
                    : goesToNext
                      ? 'Return and next'
                      : 'Return grade'}
              </Button>
            </div>
          )}
        </footer>
      )}
    </div>
  );
}
