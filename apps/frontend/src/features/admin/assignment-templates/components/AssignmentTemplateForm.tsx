import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ClipboardList, Lock } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import type { CourseOutlineModule } from '@/features/admin/courses/model/types';
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { AssignmentStudentPreview } from '@/features/assignments/components/AssignmentStudentPreview';
import {
  normalizeBlueprintItems,
  normalizeRubric,
  questionAnchorId,
} from '@/features/assignments/model/blueprint';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
  type BlueprintErrors,
} from '@/features/assignments/model/blueprint-form';
import { getFieldErrors } from '@/lib/api-errors';
import { CONTENT_STATUS_PRESENTATION, type ContentStatus } from '@/lib/content-status';
import { scrollToElement } from '@/lib/scroll';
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
import { ActivationChecklist } from './ActivationChecklist';
import { AssignmentTemplateStatusCard } from './AssignmentTemplateStatusCard';
import { QuestionOutline } from './QuestionOutline';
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

/** Course and lesson of a saved assignment. */
function LockedField({ label, value }: { label: string; value: string }) {
  return (
    <FormField label={label}>
      {(aria) => (
        <div className="relative">
          <Input {...aria} value={value} title={value} readOnly className="truncate pr-10" />
          <Lock
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-neutral-500"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
      )}
    </FormField>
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
  /** What is still missing before it can be activated. */
  const missing = defaults.data && Object.keys(validateBlueprint(items, null, defaults.data, true));
  const questionsComplete = missing?.length === 0;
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
        toast.success('Assignment changes saved', {
          description: status === 'ACTIVE' ? ACTIVE_EDIT_NOTE : undefined,
        });
      } else {
        toast.success('Assignment created as a draft');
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
      toast.success(next === 'ACTIVE' ? 'Assignment reactivated' : 'Assignment archived');
    } catch (error) {
      setFormError({ error });
    }
  };

  const saveAndActivate = async () => {
    try {
      const id = await save();
      try {
        await updateStatus.mutateAsync({ id, status: 'ACTIVE' });
        toast.success('Assignment activated');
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

  const goToQuestion = (clientId: string) => {
    // The questions are hidden during the preview.
    flushSync(() => {
      onViewChange?.('build');
    });
    const question = document.getElementById(questionAnchorId(clientId));
    if (!question) return;
    question.focus({ preventScroll: true });
    scrollToElement(question);
  };

  const steps = [
    { label: 'Choose a course', done: Boolean(courseId) },
    { label: 'Enter a title', done: Boolean(title.trim()) },
    { label: 'Add at least one question', done: items.length > 0 },
    { label: 'Complete every question', done: questionsComplete },
  ];

  return (
    <>
      <form
        noValidate
        onSubmit={submitForm}
        className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]"
      >
        <div className="min-w-0 space-y-6">
          {archived && (
            <Alert variant={unfinishedArchive ? 'warning' : 'info'}>
              {unfinishedArchive
                ? "This archived assignment isn't finished, so it can't be reactivated. Duplicate it to finish it."
                : 'This archived assignment is read-only.'}
            </Alert>
          )}
          {lessonUnavailable && (isEdit || !attachedTo) && (
            <Alert variant="warning">
              {isEdit
                ? 'The attached lesson is teacher only or no longer in the course, so teachers can’t publish copies of this assignment. Duplicate it to attach it elsewhere.'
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
              allowResubmission={values.allowResubmission}
            />
          )}
          {/* Hidden, not removed, so switched-off rubric text survives a look at the preview. */}
          <div ref={buildView} hidden={activeView === 'preview'} className="space-y-6">
            <div className={cardClass}>
              <FormSection title="Details" icon={ClipboardList} iconClass="bg-teal-100">
                {template ? (
                  <div className="grid gap-x-6 sm:grid-cols-2">
                    <LockedField label="Course" value={template.courseTitle} />
                    <LockedField label="Attached to" value={attachedToLabel(template)} />
                  </div>
                ) : (
                  <>
                    <div className="grid gap-x-6 sm:grid-cols-2">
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
                              setValue('courseId', value, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setValue('moduleId', '', { shouldDirty: true });
                              setValue('lessonId', '', { shouldDirty: true });
                            }}
                            disabled={busy || !courses.data}
                            placeholder={courses.isPending ? 'Loading courses…' : 'Select a course'}
                            useSearch={(search) => staticOptionSearch(courseOptions, search)}
                          />
                        )}
                      </FormField>
                      <FormField label="Attach to" help="Can't be changed after you save.">
                        {(aria) => (
                          <AsyncSelect
                            {...aria}
                            value={attachedTo}
                            initialLabel={
                              attachToOptions.find((option) => option.value === attachedTo)
                                ?.label ??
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
                    </div>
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
                    Another assignment has this title. Teachers see only the title when choosing.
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
                <div className="rounded-lg border border-border px-4 pt-1 pb-3">
                  <Switch
                    label="Allow resubmission"
                    className="font-medium"
                    checked={values.allowResubmission}
                    disabled={busy || archived}
                    onCheckedChange={(checked) => {
                      setValue('allowResubmission', checked, { shouldDirty: true });
                    }}
                  />
                  <p className="text-sm text-neutral-600 sm:pl-13">
                    A new submission replaces the old one and clears its grade. Teachers can change
                    this for their own copy.
                  </p>
                </div>
              </FormSection>
            </div>
            {defaults.isPending && (
              <div role="status" aria-label="Loading questions">
                <Skeleton className="h-64" />
              </div>
            )}
            {defaults.isError && (
              <Alert
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void defaults.refetch()}
                  >
                    Try again
                  </Button>
                }
              >
                We couldn&apos;t load the question settings.
              </Alert>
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
          {archived ? (
            formError && <ActionError failure={formError} />
          ) : (
            <div className="sticky bottom-0 z-10 -mx-1 space-y-3 rounded-t-lg border border-border bg-white p-3 sm:px-4">
              {formError && <ActionError failure={formError} />}
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-neutral-600 max-sm:hidden">
                  <span aria-hidden="true" className="text-danger">
                    *
                  </span>{' '}
                  Required field
                </p>
                <div className="ml-auto flex flex-wrap gap-3 max-sm:w-full max-sm:*:flex-1">
                  <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    // On a draft, "Activate" is the main action.
                    variant={status === 'DRAFT' ? 'secondary' : 'default'}
                    disabled={formUnavailable}
                  >
                    {isEdit ? 'Save changes' : 'Save draft'}
                  </Button>
                  {status === 'DRAFT' && (
                    <Button
                      type="button"
                      disabled={formUnavailable}
                      onClick={() => {
                        runOnce(async () => {
                          if (await check(true)) setNextStatus('ACTIVE');
                        });
                      }}
                    >
                      <Check aria-hidden="true" />
                      Activate
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        <aside
          aria-label="Assignment overview"
          className="min-w-0 space-y-4 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto"
        >
          {status === 'DRAFT' && <ActivationChecklist steps={steps} />}
          {missing && items.length > 0 && (
            <QuestionOutline
              items={items}
              isFinished={(index) =>
                !missing.some((key) => key.startsWith(`item-${String(index)}-`))
              }
              onSelect={goToQuestion}
            />
          )}
          {template && (
            <AssignmentTemplateStatusCard
              template={template}
              canReactivate={!unfinishedArchive}
              disabled={busy}
              onStatusChange={setNextStatus}
            />
          )}
        </aside>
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
