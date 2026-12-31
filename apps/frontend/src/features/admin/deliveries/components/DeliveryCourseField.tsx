/** Course picker for a new delivery: only courses the chosen school can use now. */
import type { ReactNode } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import { PATHS, withParams } from '@/lib/paths';
import type { DeliveryFormValues } from '../model/schemas';
import type { AvailableCourses } from '../use-available-courses';

/** Opens in a new tab, so the half-filled form stays. */
function NewTabLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      target="_blank"
      rel="noopener"
      className="font-medium text-primary-dark underline"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

interface DeliveryCourseFieldProps {
  control: Control<DeliveryFormValues>;
  error: string | undefined;
  disabled: boolean;
  schoolId: string;
  available: AvailableCourses;
}

export function DeliveryCourseField({
  control,
  error,
  disabled,
  schoolId,
  available,
}: DeliveryCourseFieldProps) {
  const { courses, hasSubscription, isLoading } = available;
  const chosenId = useWatch({ control, name: 'courseId' });
  const chosen = courses.find((course) => course.id === chosenId);

  let placeholder = 'Select course';
  if (!schoolId) placeholder = 'Choose a school first';
  else if (isLoading) placeholder = 'Loading courses…';

  return (
    <>
      <FormField label="Course" required error={error}>
        {(aria) => (
          <Controller
            control={control}
            name="courseId"
            render={({ field }) => (
              <Select
                {...aria}
                {...field}
                // A course from the URL that the school can't use shows as not chosen.
                value={chosen ? field.value : ''}
                disabled={disabled || courses.length === 0}
                className="w-full"
              >
                <option value="">{placeholder}</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </Select>
            )}
          />
        )}
      </FormField>
      {/* A row of its own, under both the school and the course. */}
      <div className="mb-5 space-y-1.5 empty:hidden sm:col-span-2">
        {chosen &&
          (chosen.isFull ? (
            <Alert variant="warning">
              {chosen.title} has reached its delivery limit.{' '}
              <NewTabLink to={PATHS.admin.subscriptionEdit(chosen.subscriptionId)}>
                Edit limit
              </NewTabLink>
            </Alert>
          ) : (
            <p className="text-sm text-neutral-600">
              {chosen.title}: {chosen.usage}
            </p>
          ))}
        {available.error !== null && (
          <ErrorState
            error={available.error}
            context="We couldn't load the courses of this school."
            onRetry={available.retry}
          />
        )}
        {schoolId && !isLoading && available.error === null && courses.length === 0 && (
          <p className="text-sm text-neutral-600">
            {hasSubscription ? (
              'The courses this school is subscribed to are not published.'
            ) : (
              <>
                This school has no current subscription.{' '}
                <NewTabLink to={withParams(PATHS.admin.subscriptionNew, { schoolId })}>
                  Add subscription
                </NewTabLink>
              </>
            )}
          </p>
        )}
      </div>
    </>
  );
}
