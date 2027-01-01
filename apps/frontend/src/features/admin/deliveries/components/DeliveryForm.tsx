import { FormColumns } from '@/components/form/FormColumns';
import {
  DELIVERY_LABEL_MAX_LENGTH,
  deliveryFormSchema,
  type DeliveryFormValues,
} from '../model/schemas';
import { setServerErrors } from '@/lib/server-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { AsyncSelect } from '@/components/ui/async-select';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormActions } from '@/components/form/FormActions';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useSchoolSearch } from '@/features/admin/schools/queries';
import { cn } from '@/lib/utils';
import { getAcademicYearOptions } from '../model/rules';
import type { Delivery } from '@/features/deliveries/model/types';
import { useCreateDelivery } from '../queries';
import { useAvailableCourses } from '../use-available-courses';
import { DeliveryCourseField } from './DeliveryCourseField';
import { DeliveryLivePreview } from './DeliveryLivePreview';

export function DeliveryForm({
  presetSchool,
  presetCourseId,
  onCreated,
  onCancel,
}: {
  /** School and course already chosen when the form opens. */
  presetSchool?: { id: string; name: string };
  presetCourseId?: string;
  onCreated: (delivery: Delivery) => void;
  onCancel: () => void;
}) {
  const create = useCreateDelivery();
  const [selectedSchool, setSelectedSchool] = useState(
    presetSchool && { value: presetSchool.id, label: presetSchool.name },
  );
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<DeliveryFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(deliveryFormSchema),
    defaultValues: {
      schoolId: presetSchool?.id ?? '',
      courseId: presetCourseId ?? '',
      academicYear: '',
      label: '',
    },
  });
  const values = useWatch({ control });
  const schoolId = values.schoolId ?? '';
  const available = useAvailableCourses(schoolId);
  const busy = isSubmitting || create.isPending;
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(busy);

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    setFormError(null);
    if (!available.canUse(values.courseId)) {
      const isFull = available.courses.some(({ id }) => id === values.courseId);
      setError('courseId', {
        message: isFull ? 'Raise the limit or choose another course.' : 'Choose a course.',
      });
      setFocus('courseId');
      return;
    }
    try {
      const created = await create.mutateAsync(values);
      toast.success('Delivery created. Assign a teacher, then add students.');
      onCreated(created);
    } catch (error) {
      const fields = ['schoolId', 'courseId', 'academicYear', 'label'] as const;
      if (setServerErrors(error, setError, fields, { DELIVERY_ALREADY_EXISTS: 'label' })) {
        focusFirstError();
      } else {
        setFormError({ error });
      }
    }
  });

  const course = available.courses.find(({ id }) => id === values.courseId);
  const requiredValues = [
    schoolId,
    course && !course.isFull,
    values.academicYear,
    values.label?.trim(),
  ];

  return (
    <FormColumns
      aside={
        <DeliveryLivePreview
          label={values.label ?? ''}
          academicYear={values.academicYear ?? ''}
          schoolName={selectedSchool?.value === schoolId ? selectedSchool.label : ''}
          course={course ?? null}
          required={{
            filled: requiredValues.filter(Boolean).length,
            total: requiredValues.length,
          }}
        />
      }
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className={cn(cardClass, 'min-w-0 self-start')}
      >
        <UnsavedChangesGuard when={isDirty && !isSubmitting} />
        {formError && <ActionError failure={formError} className="mb-5" />}
        <FormSection
          title="School and course"
          description="You can't change these later. Only courses with a current subscription are listed."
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
                      value={field.value}
                      onChange={(value) => {
                        // The first choice keeps a course preset from the URL.
                        if (field.value) setValue('courseId', '');
                        field.onChange(value);
                      }}
                      onSelectOption={setSelectedSchool}
                      useSearch={useSchoolSearch}
                      initialLabel={presetSchool?.name}
                      placeholder="Search active schools"
                      disabled={busy}
                    />
                  )}
                />
              )}
            </FormField>
            <DeliveryCourseField
              control={control}
              error={errors.courseId?.message}
              disabled={busy}
              schoolId={schoolId}
              available={available}
            />
          </div>
        </FormSection>
        <FormSection
          title="Class"
          description="Name it after the class, so it is easy to find. You can rename it later, but not change the year."
        >
          <div className="grid gap-x-4 sm:grid-cols-2">
            <FormField label="Delivery name" required error={errors.label?.message}>
              {(aria) => (
                <Input
                  {...aria}
                  {...register('label')}
                  maxLength={DELIVERY_LABEL_MAX_LENGTH}
                  disabled={busy}
                  placeholder="For example, Grade 5 Blue"
                />
              )}
            </FormField>
            <FormField label="Academic year" required error={errors.academicYear?.message}>
              {(aria) => (
                <Select {...aria} {...register('academicYear')} disabled={busy} className="w-full">
                  <option value="">Select academic year</option>
                  {getAcademicYearOptions().map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          </div>
        </FormSection>
        <FormActions
          busy={busy}
          busyLabel="Creating…"
          submitLabel="Create delivery"
          onCancel={onCancel}
          showRequiredNote
        />
      </form>
    </FormColumns>
  );
}
