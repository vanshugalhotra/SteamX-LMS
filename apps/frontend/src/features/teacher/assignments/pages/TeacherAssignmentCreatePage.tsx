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
import { useCreateDeliveryAssignment } from '../queries';

function validateBlueprint(
  items: ClientBlueprintItem[],
  rubric: AssignmentRubricCategory[] | null,
  defaults: AssignmentDefaults,
) {
  const errors: Record<string, string> = {};
  const { limits } = defaults;
  if (items.length === 0) errors.blueprint = 'Add at least one blueprint item';
  if (items.length > limits.maxItems) {
    errors.blueprint = `Use at most ${String(limits.maxItems)} blueprint items`;
  }
  const types = new Set(items.map((item) => item.type));
  if (types.has('SINGLE_CHOICE') && (types.has('TEXT') || types.has('FILE_UPLOAD'))) {
    errors.blueprint = 'Single-choice items cannot be mixed with text or file-upload items';
  }
  items.forEach((item, index) => {
    const key = `item-${String(index)}`;
    if (!item.prompt.trim()) errors[`${key}-prompt`] = 'Enter a prompt';
    else if (item.prompt.length > limits.promptMaxLength) {
      errors[`${key}-prompt`] = `Use at most ${String(limits.promptMaxLength)} characters`;
    } else if (/<\/?[a-z][^>]*>/i.test(item.prompt)) {
      errors[`${key}-prompt`] = 'Use plain text, not HTML';
    }

    if (item.type === 'SINGLE_CHOICE') {
      if (item.options.length < limits.options.min) {
        errors[`${key}-options`] = `Add at least ${String(limits.options.min)} options`;
      } else if (item.options.length > limits.options.max) {
        errors[`${key}-options`] = `Use at most ${String(limits.options.max)} options`;
      }
      if (item.options.filter((option) => option.isCorrect).length !== 1) {
        errors[`${key}-correct`] = 'Select exactly one correct answer';
      }
      item.options.forEach((option, optionIndex) => {
        const optionKey = `${key}-option-${String(optionIndex)}`;
        if (!option.text.trim()) errors[optionKey] = 'Enter option text';
        else if (option.text.length > limits.options.textMaxLength) {
          errors[optionKey] = `Use at most ${String(limits.options.textMaxLength)} characters`;
        } else if (/<\/?[a-z][^>]*>/i.test(option.text)) {
          errors[optionKey] = 'Use plain text, not HTML';
        }
      });
    } else if (item.type === 'TEXT') {
      const maxLength = item.config?.maxLength ?? limits.text.maxLength;
      if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > limits.text.maxLength) {
        errors[`${key}-config`] =
          `Use a text limit from 1 to ${String(limits.text.maxLength)} characters`;
      }
    } else {
      const { maxFiles, maxSizeMb, allowedTypes } = item.config;
      if (
        !Number.isInteger(maxFiles) ||
        maxFiles < limits.fileUpload.minFiles ||
        maxFiles > limits.fileUpload.maxFiles
      ) {
        errors[`${key}-files`] =
          `Use ${String(limits.fileUpload.minFiles)}–${String(limits.fileUpload.maxFiles)} files`;
      }
      if (
        !Number.isInteger(maxSizeMb) ||
        maxSizeMb < limits.fileUpload.minSizeMb ||
        maxSizeMb > limits.fileUpload.maxSizeMb
      ) {
        errors[`${key}-size`] =
          `Use ${String(limits.fileUpload.minSizeMb)}–${String(limits.fileUpload.maxSizeMb)} MiB`;
      }
      if (
        allowedTypes.length === 0 ||
        allowedTypes.some((type) => !limits.fileUpload.allowedTypes.includes(type))
      ) {
        errors[`${key}-types`] = 'Select supported file types';
      }
    }
  });

  if (rubric) {
    if (types.has('SINGLE_CHOICE'))
      errors.rubric = 'A rubric is unavailable for single-choice items';
    if (rubric.length !== defaults.rubric.size) {
      errors.rubric = `A rubric must have ${String(defaults.rubric.size)} categories`;
    }
    rubric.forEach((category, index) => {
      if (!category.name.trim()) errors[`rubric-${String(index)}-name`] = 'Enter a category name';
      else if (category.name.trim().length > limits.rubric.nameMaxLength) {
        errors[`rubric-${String(index)}-name`] =
          `Use at most ${String(limits.rubric.nameMaxLength)} characters`;
      }
      if ((category.description ?? '').length > limits.rubric.descriptionMaxLength) {
        errors[`rubric-${String(index)}-description`] =
          `Use at most ${String(limits.rubric.descriptionMaxLength)} characters`;
      }
    });
  }
  return errors;
}

function mapServerBlueprintErrors(fields: Record<string, string>) {
  const metadata: Record<string, string> = {};
  const blueprint: Record<string, string> = {};
  for (const [field, message] of Object.entries(fields)) {
    if (['title', 'description', 'dueAt', 'moduleId', 'lessonId'].includes(field)) {
      metadata[field] = message;
      continue;
    }
    const optionMatch = /^blueprint\.items\.(\d+)\.options\.(\d+)\.text$/.exec(field);
    if (optionMatch) {
      blueprint[`item-${optionMatch[1]}-option-${optionMatch[2]}`] = message;
      continue;
    }
    const configMatch =
      /^blueprint\.items\.(\d+)\.config\.(maxLength|maxFiles|maxSizeMb|allowedTypes)(?:\.\d+)?$/.exec(
        field,
      );
    if (configMatch) {
      const key =
        configMatch[2] === 'maxLength'
          ? 'config'
          : configMatch[2] === 'maxFiles'
            ? 'files'
            : configMatch[2] === 'maxSizeMb'
              ? 'size'
              : 'types';
      blueprint[`item-${configMatch[1]}-${key}`] = message;
      continue;
    }
    const itemMatch = /^blueprint\.items\.(\d+)\.(prompt|options|config)$/.exec(field);
    if (itemMatch) {
      const [, itemIndex, part] = itemMatch;
      const key =
        part === 'prompt'
          ? `item-${itemIndex}-prompt`
          : part === 'options'
            ? `item-${itemIndex}-options`
            : `item-${itemIndex}-config`;
      blueprint[key] = message;
      continue;
    }
    const rubricMatch = /^blueprint\.rubric\.(\d+)\.(name|description)$/.exec(field);
    if (rubricMatch) {
      blueprint[`rubric-${rubricMatch[1]}-${rubricMatch[2]}`] = message;
    } else if (field.startsWith('blueprint.rubric')) {
      blueprint.rubric = message;
    } else if (field.startsWith('blueprint')) {
      blueprint.blueprint = message;
    }
  }
  return { metadata, blueprint };
}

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
    const nextBlueprintErrors = validateBlueprint(blueprintItems, rubric, assignmentDefaults);
    setFieldErrors(next);
    setBlueprintErrors(nextBlueprintErrors);
    return Object.keys(next).length === 0 && Object.keys(nextBlueprintErrors).length === 0;
  };

  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!id || !defaults.data || !validate(defaults.data)) return;
    try {
      const items = blueprintItems.map((item) => {
        if (item.type === 'SINGLE_CHOICE') {
          return {
            type: item.type,
            prompt: item.prompt.trim(),
            options: item.options.map((option) => ({
              text: option.text.trim(),
              isCorrect: option.isCorrect,
            })),
          };
        }
        if (item.type === 'TEXT') {
          return {
            type: item.type,
            prompt: item.prompt.trim(),
            config: {
              maxLength: item.config?.maxLength ?? defaults.data.limits.text.maxLength,
            },
          };
        }
        return {
          type: item.type,
          prompt: item.prompt.trim(),
          config: {
            maxFiles: item.config.maxFiles,
            maxSizeMb: item.config.maxSizeMb,
            allowedTypes: item.config.allowedTypes,
          },
        };
      });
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
            items,
            rubric:
              rubric?.map((category) => ({
                name: category.name.trim(),
                description: category.description?.trim() ?? null,
              })) ?? null,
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
          enabled={rubric !== null}
          categories={rubric ?? defaults.data.rubric.categories}
          onEnabledChange={(enabled) => {
            setRubric(
              enabled ? defaults.data.rubric.categories.map((category) => ({ ...category })) : null,
            );
          }}
          onChange={setRubric}
          defaults={defaults.data}
          busy={create.isPending}
          archived={false}
          blockedByChoice={blueprintItems.some((item) => item.type === 'SINGLE_CHOICE')}
          errors={blueprintErrors}
        />
        <FormSection title="Course anchor">
          {outline.isPending ? (
            <p role="status" className="text-sm text-gray-600">
              Loading course anchors…
            </p>
          ) : outline.isError ? (
            <div className="space-y-2">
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
