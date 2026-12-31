/** One student's answers with the grade form. Give it the submission id as key. */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { API_ERROR_CODE, getFieldErrors, getLoadError, hasErrorCode } from '@/lib/api-errors';
import { formatDateTime } from '@/lib/date-helper';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import type { DeliveryAssignmentItem, TeacherSubmissionDetail } from '../model/types';
import { useGradeTeacherSubmission, useTeacherSubmission } from '../queries';
import { GradeLevelPicker } from './GradeLevelPicker';
import { LevelChip } from './LevelChip';
import { GradeSummary } from './GradeSummary';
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
      <div role="status" aria-label="Loading submission" className="space-y-4 p-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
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
  const showForm = !isAutoGraded && (grade === null || editingGrade);
  const goesToNext = grade === null && nextToGradeId !== null;

  // The form and the returned grade take each other's place, so their buttons lose the focus.
  const gradeHeadingRef = useRef<HTMLHeadingElement>(null);
  const formWasShown = useRef(showForm);
  useEffect(() => {
    if (formWasShown.current === showForm) return;
    formWasShown.current = showForm;
    gradeHeadingRef.current?.focus({ preventScroll: true });
  }, [showForm]);

  const resetForm = () => {
    setDraft({});
    setEditingGrade(false);
    setGradeError(null);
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
        setEditingGrade(true);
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

  let submitLabel = goesToNext ? 'Return and next' : 'Return grade';
  if (grade) submitLabel = 'Update grade';
  if (gradeSubmission.isPending) submitLabel = 'Returning…';

  const pickerProps = {
    levels: defaults.data?.gradeLevels ?? [],
    disabled: blocked || gradeSubmission.isPending,
  };

  return (
    <div className="@container min-w-0">
      <UnsavedChangesGuard when={isDirty} />
      <section
        aria-label="Submission summary"
        className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border bg-white p-4 sm:px-5"
      >
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
          <AvatarInitial name={student.name} colorId={student.id} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold wrap-anywhere">{student.name}</h2>
              {grade ? (
                <LevelChip level={grade.level} />
              ) : (
                <Badge variant="warning">To grade</Badge>
              )}
              {submission.isLate && <Badge variant="danger">Late</Badge>}
              {isAutoGraded && <Badge variant="neutral">Auto-graded</Badge>}
            </div>
            <p className="mt-0.5 text-sm wrap-anywhere text-neutral-700">
              {student.steamxId} · Submitted {formatDateTime(submission.submittedAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="icon"
            aria-label="Previous student"
            disabled={previousId === null}
            onClick={() => {
              if (previousId) onOpen(previousId);
            }}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          {position && (
            <span className="min-w-14 text-center text-sm text-neutral-700" aria-live="polite">
              {position}
            </span>
          )}
          <Button
            variant="secondary"
            size="icon"
            aria-label="Next student"
            disabled={nextId === null}
            onClick={() => {
              if (nextId) onOpen(nextId);
            }}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </section>
      {/* The grade sits beside the work and stays in sight, or below it without the room. */}
      <div className="grid @min-[38rem]:grid-cols-[minmax(0,1fr)_17rem] @min-[46rem]:grid-cols-[minmax(0,1fr)_19rem]">
        <SubmissionAnswers
          deliveryId={deliveryId}
          detail={detail}
          assignmentItems={assignmentItems}
        />
        <div className="min-w-0 border-border bg-neutral-50 border-t @min-[38rem]:border-t-0 @min-[38rem]:border-l">
          <section
            aria-label="Grade"
            className="flex min-w-0 flex-col @min-[38rem]:sticky @min-[38rem]:top-18.5 @min-[38rem]:max-h-[calc(100dvh-4.625rem)]"
          >
            <div className="border-b border-border px-4 py-3">
              <h2
                ref={gradeHeadingRef}
                tabIndex={-1}
                className="font-sans text-base font-semibold text-neutral-900 outline-none"
              >
                Grade
              </h2>
              {!isAutoGraded && (
                <p className="text-sm text-neutral-600" aria-live="polite">
                  {status}
                  {showForm && rubric && (
                    <span>
                      {' '}
                      · {rubricLevels.filter(Boolean).length} of {rubric.length} rated
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="scrollbar-subtle @container min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {isAutoGraded && (
                <p className="text-sm text-neutral-600">
                  Graded automatically.
                  {isResultClosed && ' Students see their result after the due date.'}
                </p>
              )}
              {!showForm && grade && <GradeSummary grade={grade} rubric={rubric} />}
              {showForm && (
                <>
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
                    <div role="status" aria-label="Loading grade levels">
                      <Skeleton className="h-19" />
                    </div>
                  )}
                  {defaults.isError && (
                    <Alert
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void defaults.refetch()}
                        >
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
                        rows={4}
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
                </>
              )}
            </div>
            {!isAutoGraded && (
              <footer className="space-y-3 border-t border-border p-4">
                {gradeError && <ActionError failure={gradeError} />}
                {showForm ? (
                  <>
                    <div className="flex gap-2">
                      {grade && (
                        <Button
                          variant="secondary"
                          disabled={gradeSubmission.isPending}
                          onClick={resetForm}
                        >
                          Cancel
                        </Button>
                      )}
                      <Button
                        className="flex-1"
                        disabled={blocked || gradeSubmission.isPending || !defaults.data}
                        onClick={() => void returnGrade()}
                      >
                        {submitLabel}
                      </Button>
                    </div>
                    <p className="text-xs text-neutral-600">
                      {student.name} sees the grade straight away.
                    </p>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={blocked}
                    onClick={() => {
                      setEditingGrade(true);
                    }}
                  >
                    <Pencil aria-hidden="true" />
                    Edit grade
                  </Button>
                )}
              </footer>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
