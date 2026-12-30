import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormActions } from '@/components/form/FormActions';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { getFieldErrors } from '@/lib/api-errors';
import type { Course } from '../model/types';
import { courseFields } from '../config/courses.config';
import { CourseStatusSection } from './CourseStatusSection';
import { SameTitleWarning } from './SameTitleWarning';
import { courseSchema, type CourseFormValues } from '../model/schemas';
import { leastUsedThumbnail } from '../model/thumbnail-usage';
import { useCreateCourse, useThumbnailUsage, useUpdateCourse } from '../queries';
import { ThumbnailPicker } from './ThumbnailPicker';

interface CourseFormProps {
  course?: Course;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: (createdCourseId: string) => void;
  onCancel: () => void;
}

export function CourseForm({ course, onDone, onCancel }: CourseFormProps) {
  const create = useCreateCourse();
  const update = useUpdateCourse();
  const thumbnailUsage = useThumbnailUsage(course?.id);
  const suggestedThumbnail = thumbnailUsage && leastUsedThumbnail(thumbnailUsage);
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // The title as it was when the admin left the field; the duplicate check runs on it.
  const [checkedTitle, setCheckedTitle] = useState('');
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { defaultValues, errors, isDirty, isSubmitting },
  } = useForm<CourseFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(courseSchema),
    defaultValues: {
      title: course?.title ?? '',
      description: course?.description ?? '',
      thumbnailKey: course && courseThumbnailKey(course),
    },
  });

  const busy = isSubmitting || create.isPending || update.isPending;
  const showError = (error: unknown) => {
    const fieldErrors = getFieldErrors(error);
    let hasMappedFieldError = false;
    for (const field of ['title', 'description'] as const) {
      if (Object.hasOwn(fieldErrors, field)) {
        setError(field, { message: fieldErrors[field] });
        hasMappedFieldError = true;
      }
    }
    if (hasMappedFieldError) {
      return;
    }

    setFormError({ error });
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    setFormError(null);
    const body = {
      title: values.title,
      description: values.description === '' ? null : values.description,
      thumbnailKey: values.thumbnailKey ?? suggestedThumbnail,
    };
    try {
      if (course) {
        // Only what changed here, so a newer change made elsewhere is not overwritten.
        const changes = {
          ...(values.title !== defaultValues?.title && { title: body.title }),
          ...(values.description !== defaultValues?.description && {
            description: body.description,
          }),
          ...(values.thumbnailKey !== defaultValues?.thumbnailKey && {
            thumbnailKey: body.thumbnailKey,
          }),
        };
        if (Object.keys(changes).length > 0) {
          await update.mutateAsync({ id: course.id, body: changes });
          toast.success('Course changes saved');
        }
        reset(values);
      } else {
        const createdCourse = await create.mutateAsync(body);
        toast.success('Course created as a draft');
        onDone?.(createdCourse.id);
      }
    } catch (error) {
      showError(error);
    }
  });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        onBlur={(event) => {
          if (event.target instanceof HTMLInputElement && event.target.name === 'title') {
            setCheckedTitle(event.target.value.trim());
          }
        }}
        className="min-w-0 rounded-lg border border-border bg-white p-4 sm:p-6"
      >
        {formError && <ActionError failure={formError} className="mb-2" />}
        <FormRenderer
          fields={courseFields}
          register={register}
          errors={errors}
          control={control}
          disabled={busy}
        />
        {!course && !busy && <SameTitleWarning title={checkedTitle} />}
        <Controller
          control={control}
          name="thumbnailKey"
          render={({ field }) => (
            <ThumbnailPicker
              value={field.value ?? suggestedThumbnail}
              onChange={field.onChange}
              usage={thumbnailUsage}
              disabled={busy}
            />
          )}
        />
        <FormActions
          busy={busy}
          submitLabel={course ? 'Save changes' : 'Add course'}
          onCancel={onCancel}
          showRequiredNote
        />
      </form>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      {course ? (
        <CourseStatusSection course={course} />
      ) : (
        <p className="rounded-3xl bg-white p-5 text-sm text-gray-600 shadow-md ring-1 ring-gray-200">
          Starts as Draft. Students never see drafts.
        </p>
      )}
    </div>
  );
}
