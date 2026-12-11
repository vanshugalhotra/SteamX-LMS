import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Check, Info, Shapes } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCourse, useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import { getErrorMessage, getFieldErrors } from '@/lib/api-errors';
import { useUnsavedChangesGuard } from '@/features/admin/modules/lessons/hooks/useUnsavedChangesGuard';
import type { AssignmentTemplate } from '../model/types';
import { assignmentTemplateFormSchema, type AssignmentTemplateFormValues } from '../model/schemas';
import { useCreateAssignmentTemplate, useUpdateAssignmentTemplate } from '../queries';

interface AssignmentTemplateFormProps {
  template?: AssignmentTemplate;
  onDone: (id?: string) => void;
  onCancel: () => void;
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
  const [formError, setFormError] = useState<string | null>(null);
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
    },
  });
  const courseId = useWatch({ control, name: 'courseId' });
  const moduleId = useWatch({ control, name: 'moduleId' });
  const lessonId = useWatch({ control, name: 'lessonId' });
  const title = useWatch({ control, name: 'title' });
  const outline = useCourseOutline(courseId);
  const blocker = useUnsavedChangesGuard(isDirty && !isSubmitting);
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
    () => lessons.map((lesson) => ({ value: lesson.id, label: lesson.title })),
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
    if (!mapped) setFormError(getErrorMessage(error));
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy || archived) return;
    setFormError(null);
    try {
      if (template) {
        const body = {
          title: values.title.trim(),
          description: values.description.trim() === '' ? null : values.description.trim(),
        };
        await update.mutateAsync({ id: template.id, body });
        reset(values);
        toast.success('Template changes saved');
        onDone();
      } else {
        const body = {
          courseId: values.courseId,
          ...(values.moduleId ? { moduleId: values.moduleId } : {}),
          ...(values.lessonId ? { lessonId: values.lessonId } : {}),
          title: values.title.trim(),
          description: values.description.trim() === '' ? null : values.description.trim(),
        };
        const created = await create.mutateAsync(body);
        toast.success('Template created as a draft');
        onDone(created.id);
      }
    } catch (error) {
      showError(error);
    }
  });

  return (
    <>
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {archived && <Alert>This archived template is read-only.</Alert>}
        {formError && <Alert>{formError}</Alert>}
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
                  <Button type="button" variant="secondary" onClick={() => void outline.refetch()}>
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
            <section className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-6">
              <h2 className="text-xl font-bold text-brand-navy">Blueprint</h2>
              <p className="mt-1 text-sm text-gray-500">
                Items appear to students in this order. Blueprint editing will be added next.
              </p>
              <div className="mt-5 rounded-2xl bg-brand-tint px-5 py-10 text-center">
                <Shapes className="mx-auto size-12 text-brand-coral" aria-hidden="true" />
                <h3 className="mt-3 text-lg font-bold text-brand-navy">Start your blueprint</h3>
                <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-gray-500">
                  Add assignment items after the template draft has been created.
                </p>
              </div>
            </section>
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
              Activating makes this template available for Teachers to copy. It does not publish an
              assignment to Students.
            </section>
          </aside>
        </div>
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-gray-200 bg-white/95 p-3 pl-4 shadow-xl backdrop-blur">
          <p className="flex min-w-56 flex-1 items-start gap-2 text-xs leading-relaxed text-gray-500">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Save your progress as a draft. You can finish the blueprint later.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            {!archived && (
              <Button
                type="submit"
                disabled={busy || (!isEdit && (courses.isPending || courses.isError))}
                className="min-w-32 rounded-full"
              >
                {busy ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save changes' : 'Save draft'}
              </Button>
            )}
          </div>
        </div>
      </form>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        description="You have unsaved template changes. If you leave this page, they will be lost."
        confirmLabel="Leave page"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
        onCancel={() => {
          if (blocker.state === 'blocked') blocker.reset();
        }}
      />
    </>
  );
}
