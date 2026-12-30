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
import { ButtonLink } from '@/components/ui/button-link';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import type { CourseOutlineModule } from '@/features/admin/courses/model/types';
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { AssignmentStudentPreview } from '@/features/assignments/components/AssignmentStudentPreview';
import { normalizeBlueprintItems, normalizeRubric } from '@/features/assignments/model/blueprint';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
  type BlueprintErrors,
} from '@/features/assignments/model/blueprint-form';
import { getFieldErrors } from '@/lib/api-errors';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { assignmentTemplateFormSchema, type AssignmentTemplateFormValues } from '../model/schemas';
import { attachedToLabel } from '../model/template-display';
import type { AssignmentTemplate } from '@/features/assignments/model/types';
import {
  useAssignmentDefaults,
  useCreateAssignmentTemplate,
  useSameTitleTemplate,
  useUpdateAssignmentTemplate,
  useUpdateAssignmentTemplateStatus,
} from '../queries';
import { TemplateStatusDialog } from './TemplateStatusDialog';

const ACTIVE_EDIT_NOTE = "New copies use your changes. Copies teachers already made don't change.";

interface AssignmentTemplateFormProps {
  /** The template being edited. Leave out to create one. */
  template?: AssignmentTemplate;
  /** Fills in a new template from an existing one. */
  copyFrom?: AssignmentTemplate;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: (createdId: string) => void;
  onCancel: () => void;
  activeView?: 'build' | 'preview';
  onViewChange?: (view: 'build' | 'preview') => void;
}

function toFormValues(source?: AssignmentTemplate): AssignmentTemplateFormValues {
  return {
    courseId: source?.courseId ?? '',
    moduleId: source?.moduleId ?? '',
    lessonId: source?.lessonId ?? '',
    title: source?.title ?? '',
    description: source?.description ?? '',
    allowResubmission: source?.blueprint.allowResubmission ?? false,
    items: normalizeBlueprintItems(source?.blueprint.items),
    rubric: normalizeRubric(source?.blueprint.rubric),
  };
}

const withStatus = (title: string, status: ContentStatus) =>
  status === 'ACTIVE' ? title : `${title} (${CONTENT_STATUS_PRESENTATION[status].label})`;

/** Each module, then its lessons. Copies attached to a teacher-only lesson could never be published. */
function attachOptions(modules: CourseOutlineModule[]): AsyncOption[] {
  return [
    { value: '', label: 'Whole course' },
    ...modules.flatMap((module) => [
      { value: module.id, label: withStatus(module.title, module.status) },
      ...module.lessons
        .filter((lesson) => lesson.audience === 'STUDENT')
        .map((lesson) => ({
          value: lesson.id,
          label: withStatus(`${module.title} › ${lesson.title}`, lesson.status),
        })),
    ]),
  ];
}

function ChecklistItem({ complete, children }: { complete: boolean; children: string }) {
  const Icon = complete ? Check : AlertTriangle;
  return (
    <li className="flex items-start gap-3">
      <span
        className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${
          complete ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
        }`}
      >
        <Icon className="size-3.5" aria-label={complete ? 'Done' : 'To do'} />
      </span>
      <span className="font-medium text-gray-700">{children}</span>
    </li>
  );
}

export function AssignmentTemplateForm({
  template,
  copyFrom,
  onDone,
  onCancel,
  activeView = 'build',
  onViewChange,
}: AssignmentTemplateFormProps) {
  const isEdit = Boolean(template);
  const status = template?.status ?? 'DRAFT';
  const archived = status === 'ARCHIVED';
  const courses = useCourses({ page: 1, limit: 100, q: '' }, { enabled: !isEdit });
  const create = useCreateAssignmentTemplate();
  const update = useUpdateAssignmentTemplate();
  const updateStatus = useUpdateAssignmentTemplateStatus();
  const defaults = useAssignmentDefaults();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [blueprintErrors, setBlueprintErrors] = useState<BlueprintErrors>({});
  const [nextStatus, setNextStatus] = useState<'ACTIVE' | 'ARCHIVED' | null>(null);
  const submissionLock = useRef(false);
  const [buildView, focusFirstError] = useFocusFirstError<HTMLDivElement>();
  const {
    control,
    register,
    trigger,
    getValues,
    setError,
    setValue,
    reset,
    getFieldState,
    formState: { errors, isDirty },
  } = useForm<AssignmentTemplateFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(assignmentTemplateFormSchema),
    defaultValues: {
      ...toFormValues(template ?? copyFrom),
      ...(copyFrom ? { title: `Copy of ${copyFrom.title}`.slice(0, 200) } : {}),
    },
  });
  const values = useWatch({ control }) as AssignmentTemplateFormValues;
  const { courseId, title, items, rubric } = values;
  const attachedTo = values.lessonId || values.moduleId;
  // An existing template needs the outline only to check its lesson.
  const outline = useCourseOutline(isEdit && !template?.lessonId ? '' : courseId);
  const sameTitle = useSameTitleTemplate(useDebouncedValue(title.trim()), courseId);
  const busy = create.isPending || update.isPending || updateStatus.isPending;
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  const questionsComplete =
    defaults.data !== undefined &&
    Object.keys(validateBlueprint(items, null, defaults.data, true)).length === 0;
  const courseOptions = useMemo<AsyncOption[]>(
    () =>
      (courses.data?.items ?? [])
        .filter((course) => course.status !== 'ARCHIVED')
        .map((course) => ({ value: course.id, label: withStatus(course.title, course.status) })),
    [courses.data?.items],
  );
  const attachToOptions = useMemo(
    () => attachOptions(outline.data?.modules ?? []),
    [outline.data?.modules],
  );
  const source = template ?? copyFrom;
  const courseName =
    courseOptions.find((option) => option.value === courseId)?.label ??
    (source?.courseId === courseId ? source.courseTitle : '');
  const unfinishedArchive = archived && defaults.data !== undefined && !questionsComplete;

  // Newer server data replaces only the untouched fields. An edited field is kept whole:
  // `keepDirtyValues` would merge the questions one by one and bring removed ones back.
  useEffect(() => {
    if (!template) return;
    const current = getValues();
    const edited = (Object.keys(current) as (keyof AssignmentTemplateFormValues)[]).filter(
      (field) => getFieldState(field).isDirty,
    );
    const next = toFormValues(template);
    // The same ids, so the question cards are not remounted and keep the focus.
    next.items = next.items.map((item, index) => ({
      ...item,
      clientId: current.items[index]?.clientId ?? item.clientId,
    }));
    reset(next);
    for (const field of edited) setValue(field, current[field], { shouldDirty: true });
  }, [getFieldState, getValues, reset, setValue, template]);

  // Teachers can't publish a copy attached to a teacher-only lesson, so it isn't carried over.
  const sourceLessonId = source?.lessonId;
  const lessonUnavailable = Boolean(
    sourceLessonId &&
    outline.data &&
    courseId === source.courseId &&
    !attachToOptions.some((option) => option.value === sourceLessonId),
  );
  useEffect(() => {
    if (!isEdit && lessonUnavailable && values.lessonId === sourceLessonId) {
      setValue('lessonId', '');
    }
  }, [isEdit, lessonUnavailable, sourceLessonId, setValue, values.lessonId]);

  const showFieldErrors = () => {
    setFormError('Fix the highlighted fields.');
    onViewChange?.('build');
    focusFirstError();
  };

  const showError = (error: unknown) => {
    const { metadata, blueprint } = mapServerBlueprintErrors(getFieldErrors(error));
    setBlueprintErrors(blueprint);
    let mapped = Object.keys(blueprint).length > 0;
    for (const field of ['courseId', 'title', 'description'] as const) {
      if (!Object.hasOwn(metadata, field)) continue;
      setError(field, { message: metadata[field] });
      mapped = true;
    }
    if (mapped) showFieldErrors();
    else setFormError({ error });
  };

  /** A draft may still miss correct answers; an active template may not. */
  const check = async (complete: boolean) => {
    if (!defaults.data) return false;
    setFormError(null);
    const fieldsValid = await trigger();
    const nextErrors = validateBlueprint(items, rubric, defaults.data, complete);
    setBlueprintErrors(nextErrors);
    if (fieldsValid && Object.keys(nextErrors).length === 0) return true;
    showFieldErrors();
    return false;
  };

  /** Creates or updates the template and returns its id. */
  const save = async () => {
    const current = getValues();
    const body = {
      title: current.title.trim(),
      description: current.description.trim() || null,
      blueprint: {
        items: toBlueprintItemsPayload(current.items),
        rubric: toRubricPayload(current.rubric),
        allowResubmission: current.allowResubmission,
      },
    };
    if (template) {
      await update.mutateAsync({ id: template.id, body });
      reset(current);
      return template.id;
    }
    const created = await create.mutateAsync({
      courseId: current.courseId,
      ...(current.moduleId ? { moduleId: current.moduleId } : {}),
      ...(current.lessonId ? { lessonId: current.lessonId } : {}),
      ...body,
    });
    return created.id;
  };

  /** Ignores a second click while the first is still running. */
  const runOnce = (action: () => Promise<void>) => {
    if (submissionLock.current) return;
    submissionLock.current = true;
    void action().finally(() => {
      submissionLock.current = false;
    });
  };

  const onSave = async () => {
    if (!(await check(status === 'ACTIVE'))) return;
    try {
      const id = await save();
      if (template) {
        toast.success('Template changes saved', {
          description: status === 'ACTIVE' ? ACTIVE_EDIT_NOTE : undefined,
        });
      } else {
        toast.success('Template created as a draft');
        onDone?.(id);
      }
    } catch (error) {
      showError(error);
    }
  };

  const changeSavedStatus = async (saved: AssignmentTemplate, next: 'ACTIVE' | 'ARCHIVED') => {
    setFormError(null);
    try {
      await updateStatus.mutateAsync({ id: saved.id, status: next });
      toast.success(next === 'ACTIVE' ? 'Template reactivated' : 'Template archived');
    } catch (error) {
      setFormError({ error });
    }
  };

  const saveAndActivate = async () => {
    try {
      const id = await save();
      try {
        await updateStatus.mutateAsync({ id, status: 'ACTIVE' });
        toast.success('Template activated');
      } catch (error) {
        if (template) throw error;
        // The draft exists now: open it below, so that retrying cannot create a second one.
        toastError(error, undefined, { context: 'Saved as draft, but not activated. Try again.' });
      }
      if (!template) onDone?.(id);
    } catch (error) {
      showError(error);
    }
  };

  const confirmStatus = async () => {
    if (nextStatus === 'ARCHIVED' || archived) {
      if (template && nextStatus) await changeSavedStatus(template, nextStatus);
    } else {
      await saveAndActivate();
    }
    setNextStatus(null);
  };

  const submitForm = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!archived) runOnce(onSave);
  };

  const formUnavailable =
    busy ||
    !defaults.data ||
    (!isEdit && !courses.data) ||
    // Until the copied lesson has been checked.
    Boolean(copyFrom && values.lessonId && outline.isPending);

  return (
    <>
      <form noValidate onSubmit={submitForm} className="space-y-5">
        {archived && <Alert variant="info">This archived template is read-only.</Alert>}
        {unfinishedArchive && (
          <Alert
            variant="warning"
            action={
              <ButtonLink
                to={`${PATHS.admin.assignmentTemplateNew}?copyFrom=${template?.id ?? ''}`}
                variant="secondary"
                size="sm"
              >
                Duplicate
              </ButtonLink>
            }
          >
            This template isn&apos;t finished, so it can&apos;t be reactivated. Duplicate it to
            finish it.
          </Alert>
        )}
        {lessonUnavailable && (isEdit || !attachedTo) && (
          <Alert variant="warning">
            {isEdit
              ? 'The attached lesson is teacher only or no longer in the course, so teachers can’t publish copies of this template. Duplicate it to attach it elsewhere.'
              : 'The original lesson is teacher only or no longer in the course, so this copy is attached to the whole course.'}
          </Alert>
        )}
        {activeView === 'preview' && (
          <AssignmentStudentPreview
            title={title}
            description={values.description}
            courseName={courseName}
            items={items}
            rubric={rubric}
          />
        )}
        {/* Hidden, not removed, so switched-off rubric text survives a look at the preview. */}
        <div
          ref={buildView}
          hidden={activeView === 'preview'}
          className={`grid items-start gap-5 ${
            status === 'DRAFT' ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : ''
          }`}
        >
          <div className="space-y-5">
            <section className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
              <h2 className="mb-5 text-xl font-bold text-brand-navy">Details</h2>
              {template ? (
                <>
                  <FormField label="Course">
                    {(aria) => (
                      <Input
                        {...aria}
                        value={template.courseTitle}
                        disabled
                        className="bg-brand-tint"
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Attached to"
                    help="Course and lesson can't be changed. To use this template elsewhere, duplicate it."
                  >
                    {(aria) => (
                      <Input
                        {...aria}
                        value={attachedToLabel(template)}
                        disabled
                        className="bg-brand-tint"
                      />
                    )}
                  </FormField>
                </>
              ) : (
                <>
                  <FormField
                    label="Course"
                    required
                    help="Can't be changed after you save."
                    error={errors.courseId?.message}
                  >
                    {(aria) => (
                      <AsyncSelect
                        {...aria}
                        value={courseId}
                        initialLabel={courseName}
                        onChange={(value) => {
                          setValue('courseId', value, { shouldDirty: true, shouldValidate: true });
                          setValue('moduleId', '', { shouldDirty: true });
                          setValue('lessonId', '', { shouldDirty: true });
                        }}
                        disabled={busy || !courses.data}
                        placeholder={courses.isPending ? 'Loading courses…' : 'Select a course'}
                        useSearch={(search) => staticOptionSearch(courseOptions, search)}
                      />
                    )}
                  </FormField>
                  {courses.isError && (
                    <Alert
                      className="mb-4"
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void courses.refetch()}
                        >
                          Retry courses
                        </Button>
                      }
                    >
                      We couldn&apos;t load the courses.
                    </Alert>
                  )}
                  <FormField label="Attach to" help="Can't be changed after you save.">
                    {(aria) => (
                      <AsyncSelect
                        {...aria}
                        value={attachedTo}
                        initialLabel={
                          attachToOptions.find((option) => option.value === attachedTo)?.label ??
                          (copyFrom && attachedToLabel(copyFrom))
                        }
                        onChange={(value) => {
                          const isModule = outline.data?.modules.some(({ id }) => id === value);
                          setValue('moduleId', isModule ? value : '', { shouldDirty: true });
                          setValue('lessonId', isModule ? '' : value, { shouldDirty: true });
                        }}
                        disabled={busy || !courseId || !outline.data}
                        placeholder={courseId ? 'Whole course' : 'Choose a course first'}
                        useSearch={(search) => staticOptionSearch(attachToOptions, search)}
                      />
                    )}
                  </FormField>
                  {outline.isError && (
                    <Alert
                      className="mb-4"
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void outline.refetch()}
                        >
                          Retry outline
                        </Button>
                      }
                    >
                      We couldn&apos;t load the course outline.
                    </Alert>
                  )}
                </>
              )}
              <FormField label="Title" required error={errors.title?.message}>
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
              {sameTitle && sameTitle.id !== template?.id && (
                <Alert variant="warning" className="mb-4">
                  Another template has this title. Teachers see only the title when choosing.
                </Alert>
              )}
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
              <Switch
                label="Allow resubmission"
                checked={values.allowResubmission}
                disabled={busy || archived}
                onCheckedChange={(checked) => {
                  setValue('allowResubmission', checked, { shouldDirty: true });
                }}
              />
              <p className="text-sm text-muted-foreground">
                A new submission replaces the old one and clears its grade. Teachers can change this
                for their own copy.
              </p>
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
                  items={items}
                  onChange={(next) => {
                    // Errors are keyed by position, so they can't follow a moved or removed question.
                    if (
                      next.length !== items.length ||
                      next.some((item, index) => item.clientId !== items[index].clientId)
                    ) {
                      setBlueprintErrors({});
                    }
                    setValue('items', next, { shouldDirty: true });
                    if (next.some((item) => item.type === 'SINGLE_CHOICE')) {
                      setValue('rubric', null, { shouldDirty: true });
                    }
                  }}
                  defaults={defaults.data}
                  busy={busy}
                  archived={archived}
                  errors={blueprintErrors}
                />
                <AssignmentRubricEditor
                  rubric={rubric}
                  initialCategories={defaults.data.rubric.categories}
                  onChange={(next) => {
                    setValue('rubric', next, { shouldDirty: true });
                  }}
                  defaults={defaults.data}
                  disabled={busy || archived}
                  blockedByChoice={hasChoice}
                  errors={blueprintErrors}
                />
              </>
            )}
          </div>
          {status === 'DRAFT' && (
            <aside className="rounded-3xl border border-gray-200 bg-white p-5 lg:sticky lg:top-24">
              <h2 className="font-bold text-brand-navy">Before you activate</h2>
              <ul className="mt-5 space-y-4 text-sm">
                <ChecklistItem complete={Boolean(courseId)}>
                  Select a course for this template
                </ChecklistItem>
                <ChecklistItem complete={Boolean(title.trim())}>Enter a title</ChecklistItem>
                <ChecklistItem complete={items.length > 0}>Add at least one question</ChecklistItem>
                <ChecklistItem complete={questionsComplete}>
                  Every question is complete
                </ChecklistItem>
              </ul>
              <p className="mt-5 text-sm leading-relaxed text-gray-500">
                You can save a draft once every question and option has text.
              </p>
            </aside>
          )}
        </div>
        <div className="sticky bottom-3 z-10 space-y-3 rounded-3xl border border-gray-200 bg-white/95 p-3 pl-4 shadow-xl backdrop-blur">
          {formError && <ActionError failure={formError} />}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="flex min-w-56 flex-1 items-start gap-2 text-xs leading-relaxed text-gray-500">
              {!archived && (
                <>
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {status === 'ACTIVE' ? ACTIVE_EDIT_NOTE : "Teachers can't see drafts."}
                </>
              )}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
                Cancel
              </Button>
              {!archived && (
                <Button
                  type="submit"
                  // On a draft, "Activate" is the main action.
                  variant={status === 'DRAFT' ? 'secondary' : 'default'}
                  disabled={formUnavailable}
                  className="min-w-32"
                >
                  {isEdit ? 'Save changes' : 'Save draft'}
                </Button>
              )}
              {status === 'DRAFT' && (
                <Button
                  type="button"
                  disabled={formUnavailable}
                  className="min-w-32"
                  onClick={() => {
                    runOnce(async () => {
                      if (await check(true)) setNextStatus('ACTIVE');
                    });
                  }}
                >
                  <Check className="size-4" aria-hidden="true" />
                  Activate
                </Button>
              )}
              {archived && (
                <Button
                  type="button"
                  disabled={busy}
                  className="min-w-32"
                  onClick={() => {
                    setNextStatus('ACTIVE');
                  }}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reactivate
                </Button>
              )}
              {template && !archived && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setNextStatus('ARCHIVED');
                  }}
                >
                  <Archive className="size-4" aria-hidden="true" />
                  Archive
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>
      <TemplateStatusDialog
        nextStatus={nextStatus}
        template={template}
        incomplete={!questionsComplete}
        hasUnsavedChanges={isDirty}
        pending={busy}
        onConfirm={() => {
          runOnce(confirmStatus);
        }}
        onCancel={() => {
          if (!busy) setNextStatus(null);
        }}
      />
      <UnsavedChangesGuard when={isDirty} />
    </>
  );
}
