import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { School } from 'lucide-react';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect } from '@/components/ui/async-select';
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
}

export function SubscriptionAccessFields({
  control,
  errors,
  disabled,
  courses,
  presetSchoolName,
}: SubscriptionAccessFieldsProps) {
  return (
    <FormSection
      icon={School}
      title="Access"
      description="School, course and start date can't be changed later."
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
        {courses.isError && (
          <div className="space-y-2 sm:col-span-2" role="alert">
            <Alert>We couldn&apos;t load the published courses.</Alert>
            <Button type="button" variant="secondary" onClick={() => void courses.refetch()}>
              Retry courses
            </Button>
          </div>
        )}
        {!courses.isPending && !courses.isError && courses.data.items.length === 0 && (
          <p className="text-xs text-gray-600 sm:col-span-2">No published courses are available.</p>
        )}
        {!courses.isError && (
          <p className="text-xs text-gray-600 sm:col-span-2">
            Only published courses can be subscribed to.
          </p>
        )}
      </div>
    </FormSection>
  );
}
