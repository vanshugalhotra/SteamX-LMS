import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/choice';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { FormSection } from '@/components/form/FormSection';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { useDelivery } from '@/features/deliveries/queries';
import { getFieldErrors } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { getDeliveryWriteBlocker } from '../config';
import { PastDueWarning } from '../components/PastDueWarning';
import { useDeliveryAssignment, useUpdateDeliveryAssignment } from '../queries';

function toDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function TeacherAssignmentEditPage() {
  const { id = '', assignmentId = '' } = useParams();
  const navigate = useNavigate();
  const assignment = useDeliveryAssignment(id, assignmentId);
  const blockedReason = getDeliveryWriteBlocker(useDelivery(id).data);
  const update = useUpdateDeliveryAssignment();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [allowResubmission, setAllowResubmission] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const initializedAssignmentId = useRef('');

  useEffect(() => {
    if (!assignment.data) return;
    if (initializedAssignmentId.current === assignment.data.id) return;
    initializedAssignmentId.current = assignment.data.id;
    // Synchronize server-loaded form defaults only when the assignment changes.
    setTitle(assignment.data.title);
    setDescription(assignment.data.description ?? '');
    setDueAt(toDateTimeLocal(assignment.data.dueAt));
    setAllowResubmission(assignment.data.allowResubmission);
  }, [assignment.data]);

  const backTo = id ? PATHS.teacher.deliveryAssignment(id, assignmentId) : PATHS.teacher.deliveries;

  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Enter a title';
    else if (title.length > 200) next.title = 'Use at most 200 characters';
    if (description.length > 2000) next.description = 'Use at most 2000 characters';
    setFieldErrors(next);
    if (!id || !assignmentId || Object.keys(next).length) return;
    try {
      const updated = await update.mutateAsync({
        deliveryId: id,
        assignmentId,
        payload: {
          title: title.trim(),
          description: description.trim() ? description.trim() : null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
          allowResubmission,
        },
      });
      void navigate(PATHS.teacher.deliveryAssignment(id, updated.id), {
        replace: true,
        state: { from: PATHS.teacher.deliveryAssignments(id), discardChanges: true },
      });
    } catch (error) {
      const serverFields = getFieldErrors(error);
      setFieldErrors(serverFields);
      if (!Object.keys(serverFields).length) setFormError({ error });
    }
  };

  let content;
  if (!id || !assignmentId) {
    content = <Alert>Assignment not found.</Alert>;
  } else if (assignment.isPending) {
    content = (
      <p role="status" aria-label="Loading assignment" className="p-8 text-center text-sm">
        Loading assignment…
      </p>
    );
  } else if (assignment.isError) {
    content = (
      <RecordError
        resource="Assignment"
        error={assignment.error}
        backTo={PATHS.teacher.deliveryAssignments(id)}
        backLabel="Back to assignments"
        onRetry={() => void assignment.refetch()}
      />
    );
  } else {
    const detail = assignment.data;
    content = (
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {formError && <ActionError failure={formError} />}
        {blockedReason && <Alert>{blockedReason}</Alert>}
        <UnsavedChangesGuard
          when={
            title !== detail.title ||
            description !== (detail.description ?? '') ||
            dueAt !== toDateTimeLocal(detail.dueAt) ||
            allowResubmission !== detail.allowResubmission
          }
        />
        {!detail.contentEditable && (
          <Alert>
            The questions in this assignment can&apos;t be changed any more. You can still edit the
            title, description, due date and resubmission setting.
          </Alert>
        )}
        <FormSection title="Assignment details">
          <FormField label="Title *" error={fieldErrors.title}>
            {(aria) => (
              <Input
                {...aria}
                value={title}
                onChange={(event) => {
                  setTitle(event.currentTarget.value);
                }}
                maxLength={200}
                disabled={update.isPending}
                autoFocus
              />
            )}
          </FormField>
          <FormField label="Description" error={fieldErrors.description}>
            {(aria) => (
              <Textarea
                {...aria}
                value={description}
                onChange={(event) => {
                  setDescription(event.currentTarget.value);
                }}
                maxLength={2000}
                rows={5}
                disabled={update.isPending}
              />
            )}
          </FormField>
          <FormField label="Due date" error={fieldErrors.dueAt}>
            {(aria) => (
              <Input
                {...aria}
                type="datetime-local"
                value={dueAt}
                onChange={(event) => {
                  setDueAt(event.currentTarget.value);
                }}
                disabled={update.isPending}
              />
            )}
          </FormField>
          <PastDueWarning dueAt={dueAt} />
          <Checkbox
            label="Allow resubmission"
            checked={allowResubmission}
            onChange={(event) => {
              setAllowResubmission(event.currentTarget.checked);
            }}
            disabled={update.isPending}
          />
        </FormSection>
        <FormSection title="Attached to">
          <div className="flex flex-wrap gap-2">
            {detail.moduleId && <Badge variant="neutral">A module</Badge>}
            {detail.lessonId && <Badge variant="neutral">A lesson</Badge>}
            {!detail.moduleId && !detail.lessonId && <Badge variant="neutral">Whole course</Badge>}
          </div>
          <p className="mt-2 text-xs text-gray-600">
            This can&apos;t be changed after the assignment is created.
          </p>
        </FormSection>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void navigate(backTo, { replace: true });
            }}
            disabled={update.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="brand"
            disabled={update.isPending || Boolean(blockedReason)}
          >
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <FormPageLayout
      title={assignment.data?.title ?? 'Edit assignment'}
      subtitle="Update assignment details"
      backTo={backTo}
      backLabel="Assignment"
      tag={assignment.data?.status}
      tagVariant={assignment.data?.status === 'PUBLISHED' ? 'success' : 'warning'}
      className="max-w-4xl"
    >
      {content}
    </FormPageLayout>
  );
}
