import { useWatch, type UseFormReturn } from 'react-hook-form';
import { LockedField } from '@/components/form/LockedField';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { attachedToLabel } from '@/features/assignments/model/labels';
import type { AssignmentTemplate } from '@/features/assignments/model/types';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { AssignmentTemplateFormValues } from '../model/schemas';
import { useSameTitleTemplate } from '../queries';
import type { TemplateAttachment } from '../use-template-attachment';

interface TemplateDetailsFieldsProps {
  form: UseFormReturn<AssignmentTemplateFormValues>;
  attachment: TemplateAttachment;
  /** The template being edited. Its course and lesson can't change. */
  template?: AssignmentTemplate;
  copyFrom?: AssignmentTemplate;
  busy: boolean;
  archived: boolean;
}

/** Course, title, instructions and resubmission. The questions have their own editor. */
export function TemplateDetailsFields({
  form,
  attachment: { courses, outline, courseOptions, attachToOptions, courseName },
  template,
  copyFrom,
  busy,
  archived,
}: TemplateDetailsFieldsProps) {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = form;
  const [courseId, moduleId, lessonId, title, allowResubmission] = useWatch({
    control,
    name: ['courseId', 'moduleId', 'lessonId', 'title', 'allowResubmission'],
  });
  const attachedTo = lessonId || moduleId;
  const sameTitle = useSameTitleTemplate(useDebouncedValue(title.trim()), courseId);

  return (
    <>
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
          </div>
          {courses.isError && (
            <Alert
              className="mb-4"
              action={
                <Button variant="secondary" size="sm" onClick={() => void courses.refetch()}>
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
                <Button variant="secondary" size="sm" onClick={() => void outline.refetch()}>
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
          checked={allowResubmission}
          disabled={busy || archived}
          onCheckedChange={(checked) => {
            setValue('allowResubmission', checked, { shouldDirty: true });
          }}
        />
        <p className="text-sm text-neutral-600 sm:pl-13">
          A new submission replaces the old one and clears its grade. Teachers can change this for
          their own copy.
        </p>
      </div>
    </>
  );
}
