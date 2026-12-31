import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import type { useCourses } from '@/features/admin/courses/queries';
import { useSchoolSearch } from '@/features/admin/schools/queries';
import type { SubscriptionFormValues } from '../model/schemas';

interface SubscriptionAccessFieldsProps {
  control: Control<SubscriptionFormValues>;
  errors: FieldErrors<SubscriptionFormValues>;
  disabled: boolean;
  courses: ReturnType<typeof useCourses>;
  presetSchoolName?: string;
  onSchoolSelect: (school: AsyncOption) => void;
}

export function SubscriptionAccessFields({
  control,
  errors,
  disabled,
  courses,
  presetSchoolName,
  onSchoolSelect,
}: SubscriptionAccessFieldsProps) {
  return (
    <FormSection
      title="School and course"
      description="You can't change these later. Only published courses are listed."
    >
      <div className="grid gap-x-4 sm:grid-cols-2">
        <FormField label="School" required error={errors.schoolId?.message}>
          {(aria) => (
            <Controller
              control={control}
              name="schoolId"
              render={({ field }) => (
                <AsyncSelect
                  {...aria}
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  onSelectOption={onSchoolSelect}
                  useSearch={useSchoolSearch}
                  initialLabel={presetSchoolName}
                  placeholder="Select school"
                  disabled={disabled}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Course" required error={errors.courseId?.message}>
          {(aria) => (
            // Controlled, so a course from the URL is selected once the options load.
            <Controller
              control={control}
              name="courseId"
              render={({ field }) => (
                <Select
                  {...aria}
                  {...field}
                  disabled={disabled || courses.isPending || courses.isError}
                  className="w-full"
                >
                  <option value="">
                    {courses.isPending ? 'Loading published courses…' : 'Select course'}
                  </option>
                  {courses.data?.items.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </Select>
              )}
            />
          )}
        </FormField>
      </div>
      {courses.isError && (
        <Alert
          className="mb-5"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void courses.refetch()}
            >
              Retry
            </Button>
          }
        >
          We couldn&apos;t load the published courses.
        </Alert>
      )}
      {courses.data?.items.length === 0 && (
        <Alert variant="info" className="mb-5">
          No course is published yet. Publish one first, then come back here.
        </Alert>
      )}
    </FormSection>
  );
}
