import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { BookOpen } from 'lucide-react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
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
import {
  AssignmentContentFields,
  type AssignmentContentValues,
} from '../components/AssignmentContentFields';
import { AssignmentDetailsFields } from '../components/AssignmentDetailsFields';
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
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentDetail;
  defaults: AssignmentDefaults;
  from: string;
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
  const detailPath = PATHS.teacher.deliveryAssignment(delivery.id, assignment.id);

  const check = () => ({
    ...validateDetails(details, defaults, isOpen ? 'Open assignments need a due date' : null),
    ...(!lockReason && validateBlueprint(content.items, content.rubric, defaults, false)),
  });
  // Checked again on every change, so an error goes away as soon as it is fixed.
  const errors = { ...serverErrors, ...(checkFailed && check()) };

  const save = async () => {
    setFormError(null);
    setServerErrors({});
    if (Object.keys(check()).length > 0) {
      setCheckFailed(true);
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
      focusFirstError();
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <UnsavedChangesGuard when={isDirty} />
      {isOpen && (
        <p className="text-sm text-muted-foreground">
          Students see your changes as soon as you save.
        </p>
      )}
      <AssignmentDetailsFields
        values={details}
        onChange={(change) => {
          setDetails({ ...details, ...change });
          setServerErrors({});
        }}
        errors={errors}
        limits={defaults.limits}
        isQuiz={hasSingleChoice(content.items)}
        dueAtHelp={dueAtHelp(assignment)}
        disabled={update.isPending}
      />
      {lockReason ? (
        <Alert variant="info">{lockReason}</Alert>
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
      <FormSection icon={BookOpen} title="Attached to">
        <p className="text-sm font-medium">{anchorLabel(assignment, outline.data)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This can&apos;t be changed after the assignment is created.
        </p>
      </FormSection>
      {formError && <ActionError failure={formError} />}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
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
      </div>
    </form>
  );
}

export function TeacherAssignmentEditPage() {
  const { id = '', assignmentId = '' } = useParams();
  const location = useLocation();
  const from = getReturnPath(location.state) ?? PATHS.teacher.deliveryAssignments(id);
  const assignment = useDeliveryAssignment(id, assignmentId);
  const delivery = useDelivery(id);
  const defaults = useAssignmentDefaults();
  const status = assignment.data && ASSIGNMENT_STATUS[assignment.data.status];
  const loadError = getLoadError(assignment) ?? getLoadError(delivery);
  const defaultsError = getLoadError(defaults);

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
    content = (
      <p role="status" aria-label="Loading assignment" className="p-8 text-center text-sm">
        Loading assignment…
      </p>
    );
  } else {
    content = (
      <EditForm
        key={assignment.data.id}
        delivery={delivery.data}
        assignment={assignment.data}
        defaults={defaults.data}
        from={from}
      />
    );
  }

  return (
    <FormPageLayout
      title={assignment.data?.title ?? 'Edit assignment'}
      subtitle="Edit assignment"
      backTo={id ? PATHS.teacher.deliveryAssignment(id, assignmentId) : PATHS.teacher.deliveries}
      backState={{ from }}
      backLabel="Assignment"
      tag={status?.label}
      tagVariant={status?.variant}
      className="max-w-4xl"
      tabs={delivery.data && <DeliveryBlockedNotice delivery={delivery.data} />}
    >
      {content}
    </FormPageLayout>
  );
}
