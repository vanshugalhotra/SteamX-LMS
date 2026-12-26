import { useCallback, useMemo, useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import type {
  AssignmentDefaults,
  AssignmentRubricCategory,
} from '@/features/assignments/model/types';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
} from '@/features/assignments/model/blueprint-form';
import type { ClientBlueprintItem } from '@/features/assignments/model/blueprint';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/choice';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { FormSection } from '@/components/form/FormSection';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { API_ERROR_CODE, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { PastDueWarning } from '../components/PastDueWarning';
import { useCreateDeliveryAssignment } from '../queries';

export function TeacherAssignmentCreatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const delivery = useDelivery(id);
  const outline = useDeliveryReleaseOutline(id);
  const defaults = useAssignmentDefaults();
  const create = useCreateDeliveryAssignment();
  const createAttempt = useCreateAttemptId();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [allowResubmission, setAllowResubmission] = useState(false);
  const [blueprintItems, setBlueprintItems] = useState<ClientBlueprintItem[]>([]);
  const [rubric, setRubric] = useState<AssignmentRubricCategory[] | null>(null);
  const [moduleId, setModuleId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [blueprintErrors, setBlueprintErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ActionFailure | null>(null);

  const validate = (assignmentDefaults: AssignmentDefaults) => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Enter a title';
    else if (title.trim().length > assignmentDefaults.limits.titleMaxLength) {
      next.title = `Use at most ${String(assignmentDefaults.limits.titleMaxLength)} characters`;
    }
    if (description.length > assignmentDefaults.limits.descriptionMaxLength) {
      next.description = `Use at most ${String(assignmentDefaults.limits.descriptionMaxLength)} characters`;
    }
    if (dueAt && Number.isNaN(new Date(dueAt).getTime())) next.dueAt = 'Enter a valid due date';
    if (moduleId && lessonId) next.lessonId = 'Choose a module or a lesson, not both';
    const nextBlueprintErrors = validateBlueprint(blueprintItems, rubric, assignmentDefaults, true);
    setFieldErrors(next);
    setBlueprintErrors(nextBlueprintErrors);
    return Object.keys(next).length === 0 && Object.keys(nextBlueprintErrors).length === 0;
  };

  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!id || !defaults.data || !validate(defaults.data)) return;
    try {
      const created = await create.mutateAsync({
        deliveryId: id,
        payload: {
          id: createAttempt.id,
          title: title.trim(),
          description: description.trim() ? description.trim() : null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
          ...(moduleId ? { moduleId } : {}),
          ...(lessonId ? { lessonId } : {}),
          blueprint: {
            items: toBlueprintItemsPayload(blueprintItems),
            rubric: toRubricPayload(rubric),
            allowResubmission,
          },
        },
      });
      createAttempt.renew();
      void navigate(PATHS.teacher.deliveryAssignment(id, created.id), {
        replace: true,
        state: { from: PATHS.teacher.deliveryAssignments(id), discardChanges: true },
      });
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message('Assignment was already created. The assignments list has been refreshed.');
        void navigate(backTo, { replace: true, state: { discardChanges: true } });
        return;
      }
      const mapped = mapServerBlueprintErrors(getFieldErrors(error));
      setFieldErrors(mapped.metadata);
      setBlueprintErrors(mapped.blueprint);
      setFormError({ error });
    }
  };

  const unavailable =
    delivery.data && (delivery.data.status !== 'ACTIVE' || !delivery.data.subscriptionActive);
  const modules = useMemo(() => outline.data?.modules ?? [], [outline.data?.modules]);
  // A teacher-only anchor can never be published, and the anchor cannot be changed later.
  const lessons = useMemo(
    () =>
      modules.flatMap((module) => module.lessons).filter((lesson) => lesson.audience === 'STUDENT'),
    [modules],
  );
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
    content = (
      <RecordError
        resource="Delivery"
        error={delivery.error}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void delivery.refetch()}
      />
    );
  } else if (unavailable) {
    content = (
      <Alert>
        {delivery.data.status !== 'ACTIVE'
          ? 'Assignments can only be created for an active delivery.'
          : 'Assignments require an active subscription.'}
      </Alert>
    );
  } else if (defaults.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading assignment defaults…
      </p>
    );
  } else if (defaults.isError) {
    content = <ErrorState error={defaults.error} onRetry={() => void defaults.refetch()} />;
  } else {
    content = (
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {formError && <ActionError failure={formError} />}
        <UnsavedChangesGuard
          when={[
            title,
            description,
            dueAt,
            allowResubmission,
            blueprintItems.length,
            rubric,
            moduleId,
            lessonId,
          ].some(Boolean)}
        />
        <FormSection title="Assignment details">
          <FormField label="Title *" error={fieldErrors.title}>
            {(aria) => (
              <Input
                {...aria}
                value={title}
                onChange={(event) => {
                  setTitle(event.currentTarget.value);
                }}
                maxLength={defaults.data.limits.titleMaxLength}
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
                maxLength={defaults.data.limits.descriptionMaxLength}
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
          <PastDueWarning dueAt={dueAt} />
          <Checkbox
            label="Allow resubmission"
            checked={allowResubmission}
            onChange={(event) => {
              setAllowResubmission(event.currentTarget.checked);
            }}
            disabled={create.isPending}
          />
        </FormSection>
        <AssignmentBlueprintEditor
          items={blueprintItems}
          onChange={(items) => {
            setBlueprintItems(items);
            if (items.some((item) => item.type === 'SINGLE_CHOICE')) setRubric(null);
          }}
          defaults={defaults.data}
          busy={create.isPending}
          archived={false}
          errors={blueprintErrors}
        />
        <AssignmentRubricEditor
          rubric={rubric}
          initialCategories={defaults.data.rubric.categories}
          onChange={setRubric}
          defaults={defaults.data}
          disabled={create.isPending}
          blockedByChoice={blueprintItems.some((item) => item.type === 'SINGLE_CHOICE')}
          errors={blueprintErrors}
        />
        <FormSection title="Attached to">
          {outline.isPending ? (
            <p role="status" className="text-sm text-gray-600">
              Loading modules and lessons…
            </p>
          ) : outline.isError ? (
            <div className="space-y-2">
              <Alert>We couldn&apos;t load the modules and lessons.</Alert>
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
                    placeholder="Whole course"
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
                    placeholder="No lesson"
                    disabled={create.isPending}
                  />
                )}
              </FormField>
            </div>
          )}
        </FormSection>
        <Alert variant="warning">
          Check everything. Questions, rubric and the linked lesson can&apos;t be changed after
          this, even in Draft.
        </Alert>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void navigate(backTo, { replace: true });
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
