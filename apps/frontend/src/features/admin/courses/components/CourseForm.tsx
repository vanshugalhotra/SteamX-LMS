import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, Image } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import {
  COURSE_THUMBNAIL_KEYS,
  COURSE_THUMBNAILS,
  courseThumbnailKey,
} from '@/components/course/course-thumbnails';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormActions } from '@/components/form/FormActions';
import { FormSection } from '@/components/form/FormSection';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { ButtonLink } from '@/components/ui/button-link';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { getFieldErrors } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { cn } from '@/lib/utils';
import type { Course } from '../model/types';
import { courseFields } from '../config/courses.config';
import { CourseCardContent } from './CourseCardContent';
import { CourseDeleteCard } from './CourseDeleteCard';
import { CourseStatusSection } from './CourseStatusSection';
import { SameTitleWarning } from './SameTitleWarning';
import { courseSchema, type CourseFormValues } from '../model/schemas';
import { useCreateCourse, useUpdateCourse } from '../queries';
import { ThumbnailPicker } from './ThumbnailPicker';

interface CourseFormProps {
  course?: Course;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: (createdCourseId: string) => void;
  onCancel: () => void;
}

function randomThumbnail() {
  return COURSE_THUMBNAIL_KEYS[Math.floor(Math.random() * COURSE_THUMBNAIL_KEYS.length)];
}

export function CourseForm({ course, onDone, onCancel }: CourseFormProps) {
  const create = useCreateCourse();
  const update = useUpdateCourse();
  // A new course starts with a random one, so courses do not all end up with the same picture.
  const [initialThumbnail] = useState(() =>
    course ? courseThumbnailKey(course) : randomThumbnail(),
  );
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
      thumbnailKey: initialThumbnail,
    },
  });

  const busy = isSubmitting || create.isPending || update.isPending;
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(busy);
  const { title, description, thumbnailKey } = useWatch({ control });
  const previewThumbnail = thumbnailKey ?? initialThumbnail;
  const iconClass = COURSE_THUMBNAILS[previewThumbnail].sky;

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
      focusFirstError();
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
      thumbnailKey: values.thumbnailKey,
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
        if (Object.keys(changes).length === 0) {
          toast.info('No changes to save');
          return;
        }
        await update.mutateAsync({ id: course.id, body: changes });
        toast.success('Changes saved');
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
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-6">
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          onBlur={(event) => {
            if (event.target instanceof HTMLInputElement && event.target.name === 'title') {
              setCheckedTitle(event.target.value.trim());
            }
          }}
          className={cn(cardClass, 'min-w-0')}
        >
          {formError && <ActionError failure={formError} className="mb-5" />}
          <FormSection title="Course details" icon={BookOpen} iconClass={iconClass}>
            <FormRenderer
              fields={courseFields}
              register={register}
              errors={errors}
              control={control}
              disabled={busy}
            />
            {!course && !busy && <SameTitleWarning title={checkedTitle} />}
          </FormSection>
          <FormSection title="Thumbnail" icon={Image} iconClass={iconClass}>
            <Controller
              control={control}
              name="thumbnailKey"
              render={({ field }) => (
                <ThumbnailPicker value={field.value} onChange={field.onChange} disabled={busy} />
              )}
            />
          </FormSection>
          <FormActions
            busy={busy}
            submitLabel={course ? 'Save changes' : 'Add course'}
            onCancel={onCancel}
            showRequiredNote
          />
        </form>
        {course && (
          <>
            <CourseStatusSection course={course} />
            <CourseDeleteCard course={course} />
          </>
        )}
      </div>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      <div className="min-w-0 space-y-4 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <LivePreviewCard
          note={
            course ? undefined : 'Starts as a draft. Students can’t see it until you publish it.'
          }
        >
          <CourseCardContent
            title={title?.trim().length ? title.trim() : 'Your new course'}
            description={description?.trim().length ? description.trim() : null}
            thumbnail={previewThumbnail}
            status={course?.status ?? 'DRAFT'}
          />
        </LivePreviewCard>
        {course && (
          <ButtonLink
            to={PATHS.admin.courseCurriculum(course.id)}
            variant="secondary"
            className="w-full"
          >
            Open curriculum
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
