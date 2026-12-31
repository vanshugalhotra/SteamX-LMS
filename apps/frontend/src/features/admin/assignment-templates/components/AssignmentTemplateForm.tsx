import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ClipboardList } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import {
  AssignmentEditorColumns,
  AssignmentSaveBar,
  type AssignmentEditorView,
} from '@/features/assignments/components/AssignmentEditorLayout';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { AssignmentStudentPreview } from '@/features/assignments/components/AssignmentStudentPreview';
import { QuestionOutline } from '@/features/assignments/components/QuestionOutline';
import { ReadyChecklist } from '@/features/assignments/components/ReadyChecklist';
import { normalizeBlueprintItems, normalizeRubric } from '@/features/assignments/model/blueprint';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
  type BlueprintErrors,
} from '@/features/assignments/model/blueprint-form';
import { getFieldErrors } from '@/lib/api-errors';
import { toastError } from '@/lib/toast-error';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { assignmentTemplateFormSchema, type AssignmentTemplateFormValues } from '../model/schemas';
import type { AssignmentTemplate } from '@/features/assignments/model/types';
import {
  useAssignmentDefaults,
  useCreateAssignmentTemplate,
  useUpdateAssignmentTemplate,
  useUpdateAssignmentTemplateStatus,
} from '../queries';
import { useTemplateAttachment } from '../use-template-attachment';
import { AssignmentTemplateStatusCard } from './AssignmentTemplateStatusCard';
import { TemplateDetailsFields } from './TemplateDetailsFields';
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
  activeView?: AssignmentEditorView;
  onViewChange?: (view: AssignmentEditorView) => void;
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
  const create = useCreateAssignmentTemplate();
  const update = useUpdateAssignmentTemplate();
  const updateStatus = useUpdateAssignmentTemplateStatus();
  const defaults = useAssignmentDefaults();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [blueprintErrors, setBlueprintErrors] = useState<BlueprintErrors>({});
  const [nextStatus, setNextStatus] = useState<'ACTIVE' | 'ARCHIVED' | null>(null);
  const submissionLock = useRef(false);
  const [buildView, focusFirstError] = useFocusFirstError<HTMLDivElement>();
  const form = useForm<AssignmentTemplateFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(assignmentTemplateFormSchema),
    defaultValues: {
      ...toFormValues(template ?? copyFrom),
      ...(copyFrom ? { title: `Copy of ${copyFrom.title}`.slice(0, 200) } : {}),
    },
  });
  const {
    control,
    trigger,
    getValues,
    setError,
    setValue,
    reset,
    getFieldState,
    formState: { isDirty },
  } = form;
  const values = useWatch({ control }) as AssignmentTemplateFormValues;
  const { courseId, title, items, rubric } = values;
  const attachment = useTemplateAttachment(form, { template, copyFrom });
  const { courses, outline, courseName, lessonUnavailable } = attachment;
  const attachedTo = values.lessonId || values.moduleId;
  const busy = create.isPending || update.isPending || updateStatus.isPending;
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  /** What is still missing before it can be activated. */
  const missing = defaults.data && Object.keys(validateBlueprint(items, null, defaults.data, true));
  const questionsComplete = missing?.length === 0;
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

  const steps = [
    { label: 'Choose a course', done: Boolean(courseId) },
    { label: 'Enter a title', done: Boolean(title.trim()) },
    { label: 'Add at least one question', done: items.length > 0 },
    { label: 'Complete every question', done: questionsComplete },
  ];

  return (
    <>
      <form noValidate onSubmit={submitForm}>
        <AssignmentEditorColumns
          aside={
            <>
              {status === 'DRAFT' && (
                <ReadyChecklist
                  title="Before you activate"
                  readyTitle="Ready to activate"
                  steps={steps}
                  note="Teachers can't see drafts. You can save one once every question and option has text."
                />
              )}
              {missing && items.length > 0 && (
                <QuestionOutline
                  items={items}
                  isFinished={(index) =>
                    !missing.some((key) => key.startsWith(`item-${String(index)}-`))
                  }
                  onShowQuestions={() => onViewChange?.('build')}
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
            </>
          }
        >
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
                <TemplateDetailsFields
                  form={form}
                  attachment={attachment}
                  template={template}
                  copyFrom={copyFrom}
                  busy={busy}
                  archived={archived}
                />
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
            <AssignmentSaveBar error={formError}>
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
            </AssignmentSaveBar>
          )}
        </AssignmentEditorColumns>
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
