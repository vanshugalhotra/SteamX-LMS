import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormSection } from '@/components/form/FormSection';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage, getFieldErrors } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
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
  const update = useUpdateDeliveryAssignment();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [allowResubmission, setAllowResubmission] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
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
        state: { from: PATHS.teacher.deliveryAssignments(id) },
      });
    } catch (error) {
      const serverFields = getFieldErrors(error);
      setFieldErrors(serverFields);
      if (!Object.keys(serverFields).length) setFormError(getErrorMessage(error));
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
    const status = assignment.error instanceof ApiError ? assignment.error.status : 0;
    content = (
      <div role="alert" className="space-y-3">
        <Alert>
          {status === 404
            ? 'Assignment not found.'
            : status === 403
              ? "You don't have access to this assignment."
              : "We couldn't load this assignment."}
        </Alert>
        {status !== 404 && status !== 403 && (
          <Button variant="secondary" onClick={() => void assignment.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else {
    const detail = assignment.data;
    content = (
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        {!detail.contentEditable && (
          <Alert>
            Assignment content is locked by its current backend editability state. The title,
            description, due date, and resubmission setting remain editable where allowed.
          </Alert>
        )}
        <FormSection title="Assignment details" accent="coral">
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
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allowResubmission}
              onChange={(event) => {
                setAllowResubmission(event.currentTarget.checked);
              }}
              disabled={update.isPending}
              className="size-4 accent-coral-600"
            />
            Allow resubmission
          </label>
        </FormSection>
        <FormSection title="Anchor context" accent="teal">
          <div className="flex flex-wrap gap-2">
            {detail.moduleId && <Badge variant="neutral">Module anchor preserved</Badge>}
            {detail.lessonId && <Badge variant="neutral">Lesson anchor preserved</Badge>}
            {!detail.moduleId && !detail.lessonId && (
              <Badge variant="neutral">Whole-course assignment</Badge>
            )}
          </div>
          <p className="mt-2 text-xs text-gray-600">
            Assignment anchors are frozen and cannot be changed after creation.
          </p>
        </FormSection>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void navigate(backTo);
            }}
            disabled={update.isPending}
          >
            Cancel
          </Button>
          <Button type="submit" variant="brand" disabled={update.isPending}>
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
