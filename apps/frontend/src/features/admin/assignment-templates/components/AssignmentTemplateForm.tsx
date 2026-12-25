import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Archive, Check, Info, RotateCcw } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCourse, useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import { getFieldErrors } from '@/lib/api-errors';
import { toastError } from '@/lib/toast-error';
import type { AssignmentTemplate } from '../model/types';
import { assignmentTemplateFormSchema, type AssignmentTemplateFormValues } from '../model/schemas';
import {
  useAssignmentDefaults,
  useCreateAssignmentTemplate,
  useUpdateAssignmentTemplate,
  useUpdateAssignmentTemplateStatus,
} from '../queries';
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import {
  normalizeBlueprintItems,
  normalizeRubric,
  type ClientBlueprintItem,
} from '../model/blueprint';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import {
  AssignmentTemplateStudentPreview,
  type StudentPreviewItem,
} from './AssignmentTemplateStudentPreview';

interface AssignmentTemplateFormProps {
  template?: AssignmentTemplate;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: (createdId: string) => void;
  onCancel: () => void;
  activeView?: 'build' | 'preview';
}

function ChecklistIcon({ complete }: { complete: boolean }) {
  return complete ? (
    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
      <Check className="size-3.5" aria-hidden="true" />
    </span>
  ) : (
    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
      <AlertTriangle className="size-3.5" aria-hidden="true" />
    </span>
  );
}

export function AssignmentTemplateForm({
  template,
  onDone,
  onCancel,
  activeView = 'build',
}: AssignmentTemplateFormProps) {
  const isEdit = Boolean(template);
  const archived = template?.status === 'ARCHIVED';
  const courses = useCourses(
    { page: 1, limit: 100, q: '', status: 'ACTIVE' },
    { enabled: !isEdit },
  );
  const course = useCourse(template?.courseId ?? '');
  const create = useCreateAssignmentTemplate();
  const update = useUpdateAssignmentTemplate();
  const updateStatus = useUpdateAssignmentTemplateStatus();
  const defaults = useAssignmentDefaults();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [blueprintErrors, setBlueprintErrors] = useState<Record<string, string>>({});
  const [nextStatus, setNextStatus] = useState<'ACTIVE' | 'ARCHIVED' | null>(null);
  const [statusError, setStatusError] = useState<ActionFailure | null>(null);
  const submissionLock = useRef(false);
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<AssignmentTemplateFormValues>({
    resolver: zodResolver(assignmentTemplateFormSchema),
    defaultValues: {
      courseId: template?.courseId ?? '',
      moduleId: template?.moduleId ?? '',
      lessonId: template?.lessonId ?? '',
      title: template?.title ?? '',
      description: template?.description ?? '',
      blueprint: {
        items: normalizeBlueprintItems(template?.blueprint.items),
        rubric: normalizeRubric(template?.blueprint.rubric),
      },
    },
  });
  const courseId = useWatch({ control, name: 'courseId' });
  const moduleId = useWatch({ control, name: 'moduleId' });
  const lessonId = useWatch({ control, name: 'lessonId' });
  const title = useWatch({ control, name: 'title' });
  const blueprintItems = useWatch({ control, name: 'blueprint.items' });
  const blueprintRubric = useWatch({ control, name: 'blueprint.rubric' });
  const description = useWatch({ control, name: 'description' });
  const outline = useCourseOutline(courseId);
  const busy = isSubmitting || create.isPending || update.isPending;
  const modules = useMemo(() => outline.data?.modules ?? [], [outline.data?.modules]);
  const lessons = useMemo(() => modules.flatMap((module) => module.lessons), [modules]);
  const courseOptions = useMemo<AsyncOption[]>(
    () => (courses.data?.items ?? []).map(({ id, title }) => ({ value: id, label: title })),
    [courses.data?.items],
  );
  const moduleOptions = useMemo<AsyncOption[]>(
    () => modules.map((module) => ({ value: module.id, label: module.title })),
    [modules],
  );
  const lessonOptions = useMemo<AsyncOption[]>(
    // Copies of a template anchored to a teacher-only lesson could never be published.
    () =>
      lessons
        .filter((lesson) => lesson.audience === 'STUDENT')
        .map((lesson) => ({ value: lesson.id, label: lesson.title })),
    [lessons],
  );
  const courseName = course.data?.title ?? template?.courseId ?? '';
  const selectedCourseName =
    courseOptions.find((option) => option.value === courseId)?.label ?? courseName;
  const selectedModuleName =
    modules.find((module) => module.id === template?.moduleId)?.title ?? 'Whole course';
  const selectedLessonName =
    lessons.find((lesson) => lesson.id === template?.lessonId)?.title ?? 'No lesson anchor';

  useEffect(() => {
    if (template)
      reset({
        courseId: template.courseId,
        moduleId: template.moduleId ?? '',
        lessonId: template.lessonId ?? '',
        title: template.title,
        description: template.description ?? '',
        blueprint: {
          items: normalizeBlueprintItems(template.blueprint.items),
          rubric: normalizeRubric(template.blueprint.rubric),
        },
      });
  }, [reset, template]);

  const showError = (error: unknown) => {
    const fieldErrors = getFieldErrors(error);
    let mapped = false;
    for (const field of ['courseId', 'moduleId', 'lessonId', 'title', 'description'] as const) {
      if (Object.hasOwn(fieldErrors, field)) {
        setError(field, { message: fieldErrors[field] });
        mapped = true;
      }
    }
    if (!mapped) setFormError({ error });
  };

  const validateBlueprint = (
    items: AssignmentTemplateFormValues['blueprint']['items'],
    activating = false,
  ) => {
    const limits = defaults.data?.limits;
    const nextErrors: Record<string, string> = {};
    if (!limits) return false;
    if (items.length > limits.maxItems) {
      nextErrors.blueprint = `Use at most ${String(limits.maxItems)} blueprint items`;
    }
    const types = new Set(items.map((item) => item.type));
    if (types.has('SINGLE_CHOICE') && (types.has('TEXT') || types.has('FILE_UPLOAD'))) {
      nextErrors.blueprint = 'Single-choice items cannot be mixed with text or file-upload items';
    }
    if ((activating || template?.status === 'ACTIVE') && items.length === 0) {
      nextErrors.blueprint = 'Active templates require at least one blueprint item';
    }
    items.forEach((item, index) => {
      const itemKey = `item-${String(index)}`;
      if (!item.prompt.trim()) {
        nextErrors[`${itemKey}-prompt`] = 'Enter a prompt';
      } else if (item.prompt.length > limits.promptMaxLength) {
        nextErrors[`${itemKey}-prompt`] =
          `Use at most ${String(limits.promptMaxLength)} characters`;
      }
      if (item.type === 'SINGLE_CHOICE') {
        const options = item.options ?? [];
        if (options.length < limits.options.min) {
          nextErrors[`${itemKey}-options`] = `Add at least ${String(limits.options.min)} options`;
        } else if (options.length > limits.options.max) {
          nextErrors[`${itemKey}-options`] = `Use at most ${String(limits.options.max)} options`;
        }
        if (options.filter((option) => option.isCorrect).length !== 1) {
          nextErrors[`${itemKey}-correct`] = 'Select exactly one correct answer';
        }
        options.forEach((option, optionIndex) => {
          const key = `${itemKey}-option-${String(optionIndex)}`;
          if (!option.text.trim()) nextErrors[key] = 'Enter option text';
          else if (option.text.length > limits.options.textMaxLength) {
            nextErrors[key] = `Use at most ${String(limits.options.textMaxLength)} characters`;
          }
        });
      }
      if (item.type === 'TEXT') {
        const maxLength = item.config?.maxLength ?? 0;
        if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > limits.text.maxLength) {
          nextErrors[`${itemKey}-config`] =
            `Use a text limit from 1 to ${String(limits.text.maxLength)} characters`;
        }
      }
      if (item.type === 'FILE_UPLOAD') {
        const maxFiles = item.config?.maxFiles ?? 0;
        const maxSizeMb = item.config?.maxSizeMb ?? 0;
        if (
          !Number.isInteger(maxFiles) ||
          maxFiles < limits.fileUpload.minFiles ||
          maxFiles > limits.fileUpload.maxFiles
        ) {
          nextErrors[`${itemKey}-files`] =
            `Use ${String(limits.fileUpload.minFiles)}–${String(limits.fileUpload.maxFiles)} files`;
        }
        if (
          !Number.isInteger(maxSizeMb) ||
          maxSizeMb < limits.fileUpload.minSizeMb ||
          maxSizeMb > limits.fileUpload.maxSizeMb
        ) {
          nextErrors[`${itemKey}-size`] =
            `Use ${String(limits.fileUpload.minSizeMb)}–${String(limits.fileUpload.maxSizeMb)} MiB`;
        }
        if (!item.config?.allowedTypes?.length) {
          nextErrors[`${itemKey}-types`] = 'Select at least one allowed file type';
        }
      }
    });
    setBlueprintErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateRubric = (
    items: AssignmentTemplateFormValues['blueprint']['items'],
    rubric: AssignmentTemplateFormValues['blueprint']['rubric'],
  ) => {
    const limits = defaults.data?.limits.rubric;
    if (!rubric) return true;
    if (items.some((item) => item.type === 'SINGLE_CHOICE')) {
      setBlueprintErrors((current) => ({
        ...current,
        rubric: 'A rubric is unavailable for all-Single-choice blueprints',
      }));
      return false;
    }
    if (!limits) return false;
    const nextErrors: Record<string, string> = {};
    rubric.forEach((category, index) => {
      if (!category.name.trim()) {
        nextErrors[`rubric-${String(index)}-name`] = 'Enter a category name';
      } else if (category.name.trim().length > limits.nameMaxLength) {
        nextErrors[`rubric-${String(index)}-name`] =
          `Use at most ${String(limits.nameMaxLength)} characters`;
      }
      if ((category.description ?? '').length > limits.descriptionMaxLength) {
        nextErrors[`rubric-${String(index)}-description`] =
          `Use at most ${String(limits.descriptionMaxLength)} characters`;
      }
    });
    // validateBlueprint has just replaced the errors, so add to that rather than to this render's.
    setBlueprintErrors((current) => ({ ...current, ...nextErrors }));
    return Object.keys(nextErrors).length === 0;
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy || archived) return;
    setFormError(null);
    if (!validateBlueprint(values.blueprint.items)) {
      setFormError('Fix the blueprint errors before saving.');
      return;
    }
    if (!validateRubric(values.blueprint.items, values.blueprint.rubric)) {
      setFormError('Fix the rubric errors before saving.');
      return;
    }
    try {
      const textMaxLength = defaults.data?.limits.text.maxLength ?? 20000;
      const items = values.blueprint.items.map((item) => {
        if (item.type === 'SINGLE_CHOICE') {
          return {
            type: 'SINGLE_CHOICE' as const,
            prompt: item.prompt.trim(),
            options: (item.options ?? []).map((option) => ({
              text: option.text.trim(),
              isCorrect: option.isCorrect,
            })),
          };
        }
        if (item.type === 'TEXT') {
          return {
            type: 'TEXT' as const,
            prompt: item.prompt.trim(),
            config: { maxLength: item.config?.maxLength ?? textMaxLength },
          };
        }
        return {
          type: 'FILE_UPLOAD' as const,
          prompt: item.prompt.trim(),
          config: {
            maxFiles: item.config?.maxFiles ?? 1,
            maxSizeMb: item.config?.maxSizeMb ?? 1,
            allowedTypes: item.config?.allowedTypes ?? [],
          },
        };
      });
      if (template) {
        const hasSingleChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
        const rubric = hasSingleChoice
          ? null
          : ((values.blueprint.rubric ?? null)?.map((category) => ({
              name: category.name.trim(),
              description:
                category.description?.trim() === '' ? null : (category.description?.trim() ?? null),
            })) ?? null);
        const body = {
          title: values.title.trim(),
          description: values.description.trim() === '' ? null : values.description.trim(),
          blueprint: {
            items,
            rubric,
            allowResubmission: template.blueprint.allowResubmission,
          },
        };
        await update.mutateAsync({ id: template.id, body });
        reset(values);
        toast.success('Template changes saved');
      } else {
        const rubric =
          values.blueprint.rubric?.map((category) => ({
            name: category.name.trim(),
            description:
              category.description?.trim() === '' ? null : (category.description?.trim() ?? null),
          })) ?? null;
        const body = {
          courseId: values.courseId,
          ...(values.moduleId ? { moduleId: values.moduleId } : {}),
          ...(values.lessonId ? { lessonId: values.lessonId } : {}),
          title: values.title.trim(),
          description: values.description.trim() === '' ? null : values.description.trim(),
          blueprint: {
            items,
            rubric,
            allowResubmission: false,
          },
        };
        const created = await create.mutateAsync(body);
        toast.success('Template created as a draft');
        onDone?.(created.id);
      }
    } catch (error) {
      showError(error);
    }
  });

  const submitForm = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionLock.current) return;
    submissionLock.current = true;
    void onSubmit(event).finally(() => {
      submissionLock.current = false;
    });
  };

  const confirmStatusWithoutSave = async () => {
    if (!template || !nextStatus) return;
    setStatusError(null);
    setFormError(null);
    try {
      await updateStatus.mutateAsync({ id: template.id, status: nextStatus });
      setNextStatus(null);
      toast.success(
        nextStatus === 'ACTIVE'
          ? template.status === 'ARCHIVED'
            ? 'Template reactivated'
            : 'Template activated'
          : 'Template archived',
      );
    } catch (error) {
      setNextStatus(null);
      setStatusError({ error });
    }
  };

  const confirmStatusChange = handleSubmit(
    async (values) => {
      if (!nextStatus) return;
      setStatusError(null);
      setFormError(null);
      if (nextStatus === 'ARCHIVED') {
        if (!template) {
          setNextStatus(null);
          setStatusError('Save the template draft before archiving it.');
          return;
        }
        if (template.status === 'ARCHIVED') {
          try {
            await updateStatus.mutateAsync({ id: template.id, status: 'ACTIVE' });
            setNextStatus(null);
            toast.success('Template reactivated');
          } catch (error) {
            setNextStatus(null);
            setStatusError({ error });
          }
          return;
        }
        try {
          await updateStatus.mutateAsync({ id: template.id, status: 'ARCHIVED' });
          setNextStatus(null);
          toast.success('Template archived');
        } catch (error) {
          setNextStatus(null);
          setStatusError({ error });
        }
        return;
      }
      if (!validateBlueprint(values.blueprint.items, true)) {
        setFormError('Fix the blueprint errors before activating.');
        setNextStatus(null);
        return;
      }
      if (!validateRubric(values.blueprint.items, values.blueprint.rubric)) {
        setFormError('Fix the rubric errors before activating.');
        setNextStatus(null);
        return;
      }
      if (!values.title.trim()) {
        setFormError('Enter a title before activating.');
        setNextStatus(null);
        return;
      }
      if (!isEdit && !values.courseId) {
        setFormError('Select a course before activating.');
        setNextStatus(null);
        return;
      }
      try {
        const textMaxLength = defaults.data?.limits.text.maxLength ?? 20000;
        const items = values.blueprint.items.map((item) => {
          if (item.type === 'SINGLE_CHOICE') {
            return {
              type: 'SINGLE_CHOICE' as const,
              prompt: item.prompt.trim(),
              options: (item.options ?? []).map((option) => ({
                text: option.text.trim(),
                isCorrect: option.isCorrect,
              })),
            };
          }
          if (item.type === 'TEXT') {
            return {
              type: 'TEXT' as const,
              prompt: item.prompt.trim(),
              config: { maxLength: item.config?.maxLength ?? textMaxLength },
            };
          }
          return {
            type: 'FILE_UPLOAD' as const,
            prompt: item.prompt.trim(),
            config: {
              maxFiles: item.config?.maxFiles ?? 1,
              maxSizeMb: item.config?.maxSizeMb ?? 1,
              allowedTypes: item.config?.allowedTypes ?? [],
            },
          };
        });
        const hasSingleChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
        const rubric = hasSingleChoice
          ? null
          : (values.blueprint.rubric?.map((category) => ({
              name: category.name.trim(),
              description:
                category.description?.trim() === '' ? null : (category.description?.trim() ?? null),
            })) ?? null);
        let createdId: string | undefined;
        if (template) {
          await update.mutateAsync({
            id: template.id,
            body: {
              title: values.title.trim(),
              description: values.description.trim() === '' ? null : values.description.trim(),
              blueprint: {
                items,
                rubric,
                allowResubmission: template.blueprint.allowResubmission,
              },
            },
          });
          await updateStatus.mutateAsync({ id: template.id, status: nextStatus });
        } else {
          const created = await create.mutateAsync({
            courseId: values.courseId,
            ...(values.moduleId ? { moduleId: values.moduleId } : {}),
            ...(values.lessonId ? { lessonId: values.lessonId } : {}),
            title: values.title.trim(),
            description: values.description.trim() === '' ? null : values.description.trim(),
            blueprint: { items, rubric, allowResubmission: false },
          });
          try {
            await updateStatus.mutateAsync({ id: created.id, status: nextStatus });
          } catch (error) {
            // The draft exists now: open it, so that retrying cannot create a second one.
            toastError(error, undefined, {
              context: 'The template was saved as a draft but not activated.',
            });
            reset(values);
            setNextStatus(null);
            onDone?.(created.id);
            return;
          }
          createdId = created.id;
        }
        reset(values);
        setNextStatus(null);
        toast.success('Template activated');
        if (createdId) onDone?.(createdId);
      } catch (error) {
        setNextStatus(null);
        setStatusError({ error });
      }
    },
    () => {
      // Schema errors show on the fields, which the dialog would otherwise hide.
      setNextStatus(null);
      setFormError('Fix the highlighted fields before activating.');
    },
  );

  const activating = create.isPending || update.isPending || updateStatus.isPending;

  return (
    <>
      <form noValidate onSubmit={submitForm} className="space-y-5">
        {archived && <Alert>This archived template is read-only.</Alert>}
        {formError && <ActionError failure={formError} />}
        {statusError && <ActionError failure={statusError} />}
        {activeView === 'preview' ? (
          <AssignmentTemplateStudentPreview
            title={title}
            description={description}
            courseName={selectedCourseName}
            items={(blueprintItems as ClientBlueprintItem[]).map((item): StudentPreviewItem => {
              if (item.type === 'SINGLE_CHOICE') {
                return {
                  type: 'SINGLE_CHOICE',
                  prompt: item.prompt,
                  options: item.options.map((option) => ({ text: option.text })),
                };
              }
              if (item.type === 'TEXT') {
                return {
                  type: 'TEXT',
                  prompt: item.prompt,
                  config: { maxLength: item.config?.maxLength ?? 20000 },
                };
              }
              return {
                type: 'FILE_UPLOAD',
                prompt: item.prompt,
                config: item.config,
              };
            })}
            rubric={blueprintRubric ?? null}
          />
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-5">
              <section className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
                <div className="mb-5">
                  <h2 className="text-xl font-bold text-brand-navy">Details</h2>
                </div>
                <FormField label="Course *" error={errors.courseId?.message}>
                  {(aria) =>
                    isEdit ? (
                      <Input
                        {...aria}
                        value={selectedCourseName}
                        disabled
                        className="bg-brand-tint"
                      />
                    ) : (
                      <AsyncSelect
                        {...aria}
                        value={courseId}
                        onChange={(value) => {
                          setValue('courseId', value, { shouldDirty: true });
                          setValue('moduleId', '', { shouldDirty: true });
                          setValue('lessonId', '', { shouldDirty: true });
                        }}
                        disabled={busy || courses.isPending || courses.isError}
                        placeholder={courses.isPending ? 'Loading courses…' : 'Select a course'}
                        useSearch={(search) => staticOptionSearch(courseOptions, search)}
                      />
                    )
                  }
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Module (optional)" error={errors.moduleId?.message}>
                    {(aria) =>
                      isEdit ? (
                        <Input
                          {...aria}
                          value={selectedModuleName}
                          disabled
                          className="bg-brand-tint"
                        />
                      ) : (
                        <AsyncSelect
                          {...aria}
                          value={moduleId}
                          onChange={(value) => {
                            setValue('moduleId', value, { shouldDirty: true });
                            setValue('lessonId', '', { shouldDirty: true });
                          }}
                          disabled={busy || !courseId || outline.isPending || outline.isError}
                          placeholder={courseId ? 'Whole course' : 'Choose a course first'}
                          useSearch={(search) => staticOptionSearch(moduleOptions, search)}
                        />
                      )
                    }
                  </FormField>
                  <FormField label="Lesson (optional)" error={errors.lessonId?.message}>
                    {(aria) =>
                      isEdit ? (
                        <Input
                          {...aria}
                          value={selectedLessonName}
                          disabled
                          className="bg-brand-tint"
                        />
                      ) : (
                        <AsyncSelect
                          {...aria}
                          value={lessonId}
                          onChange={(value) => {
                            setValue('lessonId', value, { shouldDirty: true });
                            setValue('moduleId', '', { shouldDirty: true });
                          }}
                          disabled={busy || !courseId || outline.isPending || outline.isError}
                          placeholder={courseId ? 'No lesson anchor' : 'Choose a course first'}
                          useSearch={(search) => staticOptionSearch(lessonOptions, search)}
                        />
                      )
                    }
                  </FormField>
                </div>
                {outline.isError && !isEdit && (
                  <div className="space-y-2" role="alert">
                    <Alert>We couldn&apos;t load the course outline.</Alert>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void outline.refetch()}
                    >
                      Retry outline
                    </Button>
                  </div>
                )}
                <FormField label="Title *" error={errors.title?.message}>
                  {(aria) => (
                    <Input
                      {...aria}
                      {...register('title')}
                      maxLength={200}
                      disabled={busy || archived}
                      placeholder="e.g. Line-following bot build log"
                    />
                  )}
                </FormField>
                <FormField label="Instructions for students" error={errors.description?.message}>
                  {(aria) => (
                    <Textarea
                      {...aria}
                      {...register('description')}
                      maxLength={2000}
                      rows={4}
                      disabled={busy || archived}
                      placeholder="Explain what students should do and how it will be reviewed."
                    />
                  )}
                </FormField>
              </section>
              {defaults.isPending && (
                <div
                  role="status"
                  aria-label="Loading assignment defaults"
                  className="h-48 animate-pulse rounded-[20px] bg-gray-100"
                />
              )}
              {defaults.isError && (
                <section className="rounded-[20px] border border-gray-200 bg-white p-5.5">
                  <Alert>We couldn&apos;t load assignment defaults.</Alert>
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-3"
                    onClick={() => void defaults.refetch()}
                  >
                    Retry defaults
                  </Button>
                </section>
              )}
              {defaults.data && (
                <>
                  <AssignmentBlueprintEditor
                    items={blueprintItems as ClientBlueprintItem[]}
                    onChange={(items) => {
                      setValue('blueprint.items', items, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      if (items.some((item) => item.type === 'SINGLE_CHOICE')) {
                        setValue('blueprint.rubric', null, { shouldDirty: true });
                      }
                    }}
                    defaults={defaults.data}
                    busy={busy}
                    archived={archived}
                    errors={blueprintErrors}
                  />
                  <AssignmentRubricEditor
                    enabled={blueprintRubric !== null && blueprintRubric !== undefined}
                    categories={
                      blueprintRubric ??
                      defaults.data.rubric.categories.map((category) => ({ ...category }))
                    }
                    onEnabledChange={(enabled) => {
                      if (enabled) {
                        setValue(
                          'blueprint.rubric',
                          defaults.data.rubric.categories.map((category) => ({ ...category })),
                          { shouldDirty: true, shouldValidate: true },
                        );
                      } else {
                        setValue('blueprint.rubric', null, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                    onChange={(categories) => {
                      setValue('blueprint.rubric', categories, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }}
                    defaults={defaults.data}
                    busy={busy}
                    archived={archived}
                    blockedByChoice={(blueprintItems as ClientBlueprintItem[]).some(
                      (item) => item.type === 'SINGLE_CHOICE',
                    )}
                    errors={blueprintErrors}
                  />
                </>
              )}
            </div>
            <aside className="space-y-5 lg:sticky lg:top-24">
              <section className="rounded-3xl border border-gray-200 bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-brand-navy">Before you activate</h2>
                  <span className="rounded-full bg-brand-draft px-3 py-1 text-xs font-semibold text-brand-draft-ink">
                    Draft
                  </span>
                </div>
                <ul className="mt-5 space-y-4 text-sm">
                  <li className="flex items-start gap-3">
                    <ChecklistIcon complete={Boolean(courseId)} />
                    <span className="font-medium text-gray-700">
                      Select a course for this template
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <ChecklistIcon complete={Boolean(title.trim())} />
                    <span className="font-medium text-gray-700">Enter a title</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-navy">
                      <AlertTriangle className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-medium text-gray-700">
                      Add at least one item to the blueprint
                    </span>
                  </li>
                </ul>
                <p className="mt-5 text-sm leading-relaxed text-gray-500">
                  You can save a draft at any time.
                </p>
              </section>
              <section className="rounded-3xl border border-gray-200 bg-white p-5 text-sm leading-relaxed text-gray-500">
                <Info className="mb-3 size-5 text-brand-navy" aria-hidden="true" />
                Activating makes this template available for Teachers to copy. It does not publish
                an assignment to Students.
              </section>
            </aside>
          </div>
        )}
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-gray-200 bg-white/95 p-3 pl-4 shadow-xl backdrop-blur">
          <p className="flex min-w-56 flex-1 items-start gap-2 text-xs leading-relaxed text-gray-500">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Save your progress as a draft. You can finish the blueprint later.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            {archived ? (
              <Button
                type="button"
                disabled={busy || updateStatus.isPending}
                className="min-w-32 rounded-full"
                onClick={() => {
                  setStatusError(null);
                  setNextStatus('ACTIVE');
                }}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reactivate template
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={
                  busy ||
                  defaults.isPending ||
                  defaults.isError ||
                  (!isEdit && (courses.isPending || courses.isError))
                }
                className="min-w-32 rounded-full"
              >
                {busy ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save changes' : 'Save draft'}
              </Button>
            )}
            {!archived && template?.status === 'DRAFT' && (
              <Button
                type="button"
                disabled={busy || updateStatus.isPending || defaults.isPending || defaults.isError}
                className="min-w-32 rounded-full"
                onClick={() => {
                  setStatusError(null);
                  setNextStatus('ACTIVE');
                }}
              >
                <Check className="size-4" aria-hidden="true" />
                Activate template
              </Button>
            )}
            {!isEdit && (
              <Button
                type="button"
                disabled={busy || updateStatus.isPending || defaults.isPending || defaults.isError}
                className="min-w-32 rounded-full"
                onClick={() => {
                  setStatusError(null);
                  setNextStatus('ACTIVE');
                }}
              >
                <Check className="size-4" aria-hidden="true" />
                Activate template
              </Button>
            )}
            {!archived && template && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy || updateStatus.isPending}
                className="rounded-full"
                onClick={() => {
                  setStatusError(null);
                  setNextStatus('ARCHIVED');
                }}
              >
                <Archive className="size-4" aria-hidden="true" />
                Archive
              </Button>
            )}
          </div>
        </div>
      </form>
      <ConfirmDialog
        open={nextStatus !== null}
        tone={nextStatus === 'ARCHIVED' ? 'danger' : 'default'}
        title={
          nextStatus === 'ACTIVE'
            ? template?.status === 'ARCHIVED'
              ? 'Reactivate this template?'
              : 'Activate this template?'
            : `Archive “${template?.title ?? ''}”?`
        }
        description={
          nextStatus === 'ACTIVE'
            ? template?.status === 'ARCHIVED'
              ? 'This template will become active again and available for Teachers to copy.'
              : 'Teachers will be able to copy this template. Activating does not publish an assignment to Students.'
            : `Teachers can no longer copy it and it becomes read-only. Copies already made are not affected. You can reactivate it later.${isDirty ? ' Your unsaved changes will be lost.' : ''}`
        }
        confirmLabel={
          nextStatus === 'ACTIVE'
            ? template?.status === 'ARCHIVED'
              ? 'Confirm Reactivate'
              : 'Confirm Activate'
            : 'Confirm Archive'
        }
        pending={activating}
        pendingLabel="Updating…"
        onConfirm={() => {
          if (nextStatus === 'ARCHIVED' || template?.status === 'ARCHIVED') {
            void confirmStatusWithoutSave();
          } else if (!submissionLock.current) {
            submissionLock.current = true;
            void confirmStatusChange().finally(() => {
              submissionLock.current = false;
            });
          }
        }}
        onCancel={() => {
          if (!activating) setNextStatus(null);
        }}
      />
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
    </>
  );
}
