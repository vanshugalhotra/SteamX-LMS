import { useCallback, useMemo, useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Textarea } from '@/components/ui/textarea';
import { FormSection } from '@/components/form/FormSection';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage, getFieldErrors } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useCreateDeliveryAssignment } from '../queries';

export function TeacherAssignmentCreatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const delivery = useDelivery(id);
  const outline = useDeliveryReleaseOutline(id);
  const create = useCreateDeliveryAssignment();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [allowResubmission, setAllowResubmission] = useState(false);
  const [moduleId, setModuleId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Enter a title';
    else if (title.trim().length > 200) next.title = 'Use at most 200 characters';
    if (description.length > 2000) next.description = 'Use at most 2000 characters';
    if (dueAt && Number.isNaN(new Date(dueAt).getTime())) next.dueAt = 'Enter a valid due date';
    if (moduleId && lessonId) next.lessonId = 'Choose a module or a lesson, not both';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!id || !validate()) return;
    try {
      const created = await create.mutateAsync({
        deliveryId: id,
        payload: {
          title: title.trim(),
          description: description.trim() ? description.trim() : null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
          ...(moduleId ? { moduleId } : {}),
          ...(lessonId ? { lessonId } : {}),
          blueprint: {
            items: [],
            rubric: null,
            allowResubmission,
          },
        },
      });
      void navigate(PATHS.teacher.deliveryAssignment(id, created.id), {
        state: { from: PATHS.teacher.deliveryAssignments(id) },
      });
    } catch (error) {
      const serverFields = getFieldErrors(error);
      setFieldErrors(serverFields);
      if (!Object.keys(serverFields).length) setFormError(getErrorMessage(error));
    }
  };

  const unavailable =
    delivery.data && (delivery.data.status !== 'ACTIVE' || !delivery.data.subscriptionActive);
  const modules = useMemo(() => outline.data?.modules ?? [], [outline.data?.modules]);
  const lessons = useMemo(() => modules.flatMap((module) => module.lessons), [modules]);
  const moduleOptions = useMemo<AsyncOption[]>(
    () => modules.map((module) => ({ value: module.id, label: module.title })),
    [modules],
  );
  const lessonOptions = useMemo<AsyncOption[]>(
    () => lessons.map((lesson) => ({ value: lesson.id, label: lesson.title })),
    [lessons],
  );
  const moduleSearch = useCallback(
    (search: string) => staticOptionSearch(moduleOptions, search),
    [moduleOptions],
  );
  const lessonSearch = useCallback(
    (search: string) => staticOptionSearch(lessonOptions, search),
    [lessonOptions],
  );
  const backTo = id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries;

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (delivery.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading delivery…
      </p>
    );
  } else if (delivery.isError) {
    const status = delivery.error instanceof ApiError ? delivery.error.status : 0;
    content = (
      <div role="alert" className="space-y-3">
        <Alert>
          {status === 404
            ? 'Delivery not found.'
            : status === 403
              ? "You don't have access to this delivery."
              : "We couldn't load this delivery."}
        </Alert>
        {status !== 404 && status !== 403 && (
          <Button variant="secondary" onClick={() => void delivery.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else if (unavailable) {
    content = (
      <Alert>
        {delivery.data.status !== 'ACTIVE'
          ? 'Assignments can only be created for an active delivery.'
          : 'Assignments require an active subscription.'}
      </Alert>
    );
  } else {
    content = (
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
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
                disabled={create.isPending}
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
                disabled={create.isPending}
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
                disabled={create.isPending}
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
              disabled={create.isPending}
              className="size-4 accent-coral-600"
            />
            Allow resubmission
          </label>
        </FormSection>
        <FormSection title="Course anchor" accent="teal">
          {outline.isPending ? (
            <p role="status" className="text-sm text-gray-600">
              Loading course anchors…
            </p>
          ) : outline.isError ? (
            <div className="space-y-2" role="alert">
              <Alert>We couldn&apos;t load course anchors.</Alert>
              <Button variant="secondary" type="button" onClick={() => void outline.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Module (optional)" error={fieldErrors.moduleId}>
                {(aria) => (
                  <AsyncSelect
                    {...aria}
                    value={moduleId}
                    onChange={(value) => {
                      setModuleId(value);
                      if (value) setLessonId('');
                    }}
                    useSearch={moduleSearch}
                    initialLabel={moduleOptions.find((option) => option.value === moduleId)?.label}
                    placeholder="Select module or leave at whole course"
                    disabled={create.isPending}
                  />
                )}
              </FormField>
              <FormField label="Lesson (optional)" error={fieldErrors.lessonId}>
                {(aria) => (
                  <AsyncSelect
                    {...aria}
                    value={lessonId}
                    onChange={(value) => {
                      setLessonId(value);
                      if (value) setModuleId('');
                    }}
                    useSearch={lessonSearch}
                    initialLabel={lessonOptions.find((option) => option.value === lessonId)?.label}
                    placeholder="Select lesson or leave unanchored"
                    disabled={create.isPending}
                  />
                )}
              </FormField>
            </div>
          )}
        </FormSection>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void navigate(backTo);
            }}
            disabled={create.isPending}
          >
            Cancel
          </Button>
          <Button type="submit" variant="brand" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create assignment'}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <FormPageLayout
      title="Create assignment"
      subtitle="Add a direct assignment to this delivery"
      backTo={backTo}
      backLabel="Assignments"
      className="max-w-4xl"
    >
      {content}
    </FormPageLayout>
  );
}
