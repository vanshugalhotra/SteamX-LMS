import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { LockedField } from '@/components/form/LockedField';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { AssignmentContent } from '@/features/assignments/components/AssignmentContent';
import {
  AssignmentEditorColumns,
  AssignmentSaveBar,
  AssignmentViewSwitch,
  type AssignmentEditorView,
} from '@/features/assignments/components/AssignmentEditorLayout';
import { AssignmentStudentPreview } from '@/features/assignments/components/AssignmentStudentPreview';
import { QuestionOutline } from '@/features/assignments/components/QuestionOutline';
import { ReadyChecklist } from '@/features/assignments/components/ReadyChecklist';
import { normalizeRubric } from '@/features/assignments/model/blueprint';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
} from '@/features/assignments/model/blueprint-form';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { getReturnPath } from '@/features/auth/model/redirects';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { getFieldErrors, getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { cn } from '@/lib/utils';
import {
  AssignmentContentFields,
  type AssignmentContentValues,
} from '../components/AssignmentContentFields';
import { AssignmentDeliveryCard } from '../components/AssignmentDeliveryCard';
import { AssignmentDetailsFields } from '../components/AssignmentDetailsFields';
import { AssignmentFormSkeleton } from '../components/AssignmentFormSkeleton';
import { ASSIGNMENT_ERRORS, ASSIGNMENT_STATUS } from '../config';
import {
  anchorLabel,
  contentLockReason,
  hasSingleChoice,
  toBlueprintItems,
} from '../model/assignment';
import {
  toDetailsPayload,
  validateDetails,
  type AssignmentDetailsValues,
} from '../model/details-form';
import { toDateTimeLocal } from '@/lib/due-date';
import type { DeliveryAssignmentDetail } from '../model/types';
import { useDeliveryAssignment, useUpdateDeliveryAssignment } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'To correct questions on an open assignment, unpublish it first. This works only before the first submission.',
  'Moving the due date doesn’t remove Late marks already given.',
  'The system sends no emails. Tell students about date changes yourself.',
];

/** Only the part of the questions and rubric that changed, so other edits never touch content. */
function changedContent(current: AssignmentContentValues, saved: AssignmentContentValues) {
  const items = toBlueprintItemsPayload(current.items);
  const rubric = toRubricPayload(current.rubric);
  return {
    ...(JSON.stringify(items) !== JSON.stringify(toBlueprintItemsPayload(saved.items)) && {
      items,
    }),
    ...(JSON.stringify(rubric) !== JSON.stringify(toRubricPayload(saved.rubric)) && { rubric }),
  };
}

function dueAtHelp({ status, submissionCount }: DeliveryAssignmentDetail) {
  if (submissionCount > 0) return 'Work already submitted keeps its late mark.';
  return status === 'PUBLISHED' ? undefined : 'Needed before you can publish.';
}

function EditForm({
  delivery,
  assignment,
  defaults,
  from,
  view,
  onViewChange,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentDetail;
  defaults: AssignmentDefaults;
  from: string;
  view: AssignmentEditorView;
  onViewChange: (view: AssignmentEditorView) => void;
}) {
  const navigate = useNavigate();
  const outline = useDeliveryReleaseOutline(delivery.id);
  const update = useUpdateDeliveryAssignment();
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>();
  const [savedDetails] = useState<AssignmentDetailsValues>(() => ({
    title: assignment.title,
    description: assignment.description ?? '',
    dueAt: toDateTimeLocal(assignment.dueAt),
    allowResubmission: assignment.allowResubmission,
  }));
  const [savedContent] = useState<AssignmentContentValues>(() => ({
    items: toBlueprintItems(assignment.items),
    rubric: normalizeRubric(assignment.rubric),
  }));
  const [details, setDetails] = useState(savedDetails);
  const [content, setContent] = useState(savedContent);
  const [checkFailed, setCheckFailed] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ActionFailure | null>(null);

  const isOpen = assignment.status === 'PUBLISHED';
  const lockReason = contentLockReason(assignment);
  const contentChange = lockReason ? {} : changedContent(content, savedContent);
  const isDirty =
    Object.keys(contentChange).length > 0 ||
    JSON.stringify(details) !== JSON.stringify(savedDetails);
  const dueDateHelp = dueAtHelp(assignment);
  const detailPath = PATHS.teacher.deliveryAssignment(delivery.id, assignment.id);

  const check = () => ({
    ...validateDetails(details, defaults, isOpen ? 'Open assignments need a due date' : null),
    ...(!lockReason && validateBlueprint(content.items, content.rubric, defaults, false)),
  });
  /** What the questions still miss before they can be published. */
  const missing = Object.keys(validateBlueprint(content.items, null, defaults, true));
  // Checked again on every change, so an error goes away as soon as it is fixed.
  const errors = { ...serverErrors, ...(checkFailed && check()) };

  const save = async () => {
    setFormError(null);
    setServerErrors({});
    if (Object.keys(check()).length > 0) {
      setCheckFailed(true);
      onViewChange('build');
      focusFirstError();
      return;
    }
    try {
      const updated = await update.mutateAsync({
        deliveryId: delivery.id,
        assignmentId: assignment.id,
        payload: {
          ...toDetailsPayload(details),
          allowResubmission: details.allowResubmission,
          ...contentChange,
        },
      });
      toast.success(`${updated.title} saved`);
      void navigate(detailPath, { replace: true, state: { from, discardChanges: true } });
    } catch (error) {
      const { metadata, blueprint } = mapServerBlueprintErrors(getFieldErrors(error));
      setServerErrors({ ...metadata, ...blueprint });
      setFormError({ error, overrides: ASSIGNMENT_ERRORS });
      onViewChange('build');
      focusFirstError();
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <UnsavedChangesGuard when={isDirty} />
      <AssignmentEditorColumns
        aside={
          <>
            <AssignmentDeliveryCard delivery={delivery} />
            {!isOpen && (
              <ReadyChecklist
                title="Before you publish"
                readyTitle="Ready to publish"
                steps={[
                  { label: 'Enter a title', done: details.title.trim() !== '' },
                  { label: 'Set a due date', done: details.dueAt !== '' },
                  { label: 'Add at least one question', done: content.items.length > 0 },
                  { label: 'Complete every question', done: missing.length === 0 },
                ]}
                note="Save your changes first, then publish from the assignment's page."
              />
            )}
            {!lockReason && content.items.length > 0 && (
              <QuestionOutline
                items={content.items}
                isFinished={(index) =>
                  !missing.some((key) => key.startsWith(`item-${String(index)}-`))
                }
                onShowQuestions={() => {
                  onViewChange('build');
                }}
              />
            )}
          </>
        }
      >
        {view === 'preview' && (
          <AssignmentStudentPreview
            title={details.title}
            description={details.description}
            courseName={delivery.course.title}
            items={content.items}
            rubric={content.rubric}
            dueAt={details.dueAt}
            allowResubmission={details.allowResubmission}
          />
        )}
        {/* Hidden, not removed, so switched-off rubric text survives a look at the preview. */}
        <div hidden={view === 'preview'} className="space-y-6">
          {isOpen && <Alert variant="info">Students see your changes as soon as you save.</Alert>}
          <AssignmentDetailsFields
            values={details}
            onChange={(change) => {
              setDetails({ ...details, ...change });
              setServerErrors({});
            }}
            errors={errors}
            limits={defaults.limits}
            isQuiz={hasSingleChoice(content.items)}
            dueAtHelp={dueDateHelp}
            attachedTo={
              <LockedField
                label="Attached to"
                // Only beside another help line, so the two fields stay level.
                help={dueDateHelp && 'Can’t be changed any more.'}
                value={anchorLabel(assignment, outline.data)}
              />
            }
            disabled={update.isPending}
          />
          {lockReason ? (
            <div className={cn(cardClass, 'space-y-6')}>
              <Alert variant="info">{lockReason}</Alert>
              <AssignmentContent items={content.items} rubric={content.rubric} />
            </div>
          ) : (
            <AssignmentContentFields
              values={content}
              onChange={(next) => {
                setContent(next);
                setServerErrors({});
              }}
              defaults={defaults}
              errors={errors}
              disabled={update.isPending}
            />
          )}
        </div>
        <AssignmentSaveBar error={formError}>
          <Button
            type="button"
            variant="secondary"
            disabled={update.isPending}
            onClick={() => void navigate(detailPath, { replace: true, state: { from } })}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={update.isPending || isDeliveryBlocked(delivery)}>
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </AssignmentSaveBar>
      </AssignmentEditorColumns>
    </form>
  );
}

export function TeacherAssignmentEditPage() {
  const { id = '', assignmentId = '' } = useParams();
  const location = useLocation();
  const from = getReturnPath(location.state) ?? PATHS.teacher.deliveryAssignments(id);
  const assignment = useDeliveryAssignment(id, assignmentId);
  const delivery = useDelivery(id);
  usePageTitle(
    assignment.data ? `Edit ${assignment.data.title}` : 'Edit assignment',
    delivery.data?.label ?? 'My deliveries',
  );
  const defaults = useAssignmentDefaults();
  const [view, setView] = useState<AssignmentEditorView>('build');
  const status = assignment.data && ASSIGNMENT_STATUS[assignment.data.status];
  const loadError = getLoadError(assignment) ?? getLoadError(delivery);
  const defaultsError = getLoadError(defaults);

  let tabs = delivery.data && <DeliveryBlockedNotice delivery={delivery.data} />;
  let content;
  if (!id || !assignmentId) {
    content = <Alert>Assignment not found.</Alert>;
  } else if (loadError) {
    content = (
      <RecordError
        resource="Assignment"
        error={loadError}
        backTo={from}
        backLabel="Back to assignments"
        onRetry={() => void Promise.all([assignment.refetch(), delivery.refetch()])}
      />
    );
  } else if (defaultsError) {
    content = <ErrorState error={defaultsError} onRetry={() => void defaults.refetch()} />;
  } else if (!assignment.data || !delivery.data || !defaults.data) {
    content = <AssignmentFormSkeleton />;
  } else {
    tabs = (
      <>
        {tabs}
        <AssignmentViewSwitch value={view} onChange={setView} />
      </>
    );
    content = (
      <EditForm
        key={assignment.data.id}
        delivery={delivery.data}
        assignment={assignment.data}
        defaults={defaults.data}
        from={from}
        view={view}
        onViewChange={setView}
      />
    );
  }

  return (
    <FormPageLayout
      bare
      title={assignment.data?.title ?? 'Edit assignment'}
      subtitle={
        delivery.data ? `Edit assignment · ${delivery.data.displayName}` : 'Edit assignment'
      }
      backTo={id ? PATHS.teacher.deliveryAssignment(id, assignmentId) : PATHS.teacher.deliveries}
      backState={{ from }}
      backLabel="Assignment"
      tag={status?.label}
      tagVariant={status?.variant}
      tips={TIPS}
      tabs={tabs}
    >
      {content}
    </FormPageLayout>
  );
}
