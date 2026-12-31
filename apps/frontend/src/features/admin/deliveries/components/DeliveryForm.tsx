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
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { getAcademicYearOptions } from '../model/rules';
import type { Delivery } from '../model/types';
import { deliveryFormSchema, type DeliveryFormValues } from '../model/schemas';
import { useCreateDelivery, useUpdateDeliveryLabel } from '../queries';
import { useAvailableCourses } from '../use-available-courses';
import { DeliveryCourseField } from './DeliveryCourseField';
import { DeliveryLivePreview } from './DeliveryLivePreview';

type DeliveryFormProps =
  | {
      mode: 'create';
      /** School and course already chosen when the form opens. */
      presetSchool?: { id: string; name: string };
      presetCourseId?: string;
      onCreated: (delivery: Delivery) => void;
      onCancel: () => void;
    }
  | {
      mode: 'rename';
      delivery: Delivery;
      onDone: () => void;
      onCancel: () => void;
      onBusyChange: (busy: boolean) => void;
    };

export function DeliveryForm(props: DeliveryFormProps) {
  const isCreate = props.mode === 'create';
  const delivery = props.mode === 'rename' ? props.delivery : undefined;
  const presetSchool = isCreate ? props.presetSchool : undefined;
  const create = useCreateDelivery();
  const rename = useUpdateDeliveryLabel();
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
      schoolId: delivery?.schoolId ?? presetSchool?.id ?? '',
      courseId: delivery?.course.id ?? (isCreate ? props.presetCourseId : undefined) ?? '',
      academicYear: delivery?.academicYear ?? '',
      label: delivery?.label ?? '',
    },
  });
  const values = useWatch({ control });
  const schoolId = values.schoolId ?? '';
  const available = useAvailableCourses(isCreate ? schoolId : '');
  const busy = isSubmitting || create.isPending || rename.isPending;

  const showError = (error: unknown) => {
    const fieldErrors = getFieldErrors(error);
    let hasFieldError = false;
    for (const field of ['schoolId', 'courseId', 'academicYear', 'label'] as const) {
      if (Object.hasOwn(fieldErrors, field)) {
        setError(field, { message: fieldErrors[field] });
        hasFieldError = true;
      }
    }
    if (hasFieldError) return;
    if (hasErrorCode(error, API_ERROR_CODE.DELIVERY_ALREADY_EXISTS)) {
      setError('label', { message: getErrorMessage(error) });
      setFocus('label');
      return;
    }
    setFormError({ error });
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    setFormError(null);
    if (props.mode === 'create') {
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
        props.onCreated(created);
      } catch (error) {
        showError(error);
      }
      return;
    }
    props.onBusyChange(true);
    try {
      await rename.mutateAsync({ id: props.delivery.id, body: { label: values.label } });
      toast.success('Delivery renamed');
      props.onDone();
    } catch (error) {
      showError(error);
    } finally {
      props.onBusyChange(false);
    }
  });

  const form = (
    <form
      noValidate
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className={isCreate ? cn(cardClass, 'min-w-0 self-start') : 'space-y-5'}
    >
      {isCreate && <UnsavedChangesGuard when={isDirty && !isSubmitting} />}
      {formError && <ActionError failure={formError} className={isCreate ? 'mb-5' : undefined} />}
      {isCreate ? (
        <>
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
                    maxLength={100}
                    disabled={busy}
                    placeholder="For example, Grade 5 Blue"
                  />
                )}
              </FormField>
              <FormField label="Academic year" required error={errors.academicYear?.message}>
                {(aria) => (
                  <Select
                    {...aria}
                    {...register('academicYear')}
                    disabled={busy}
                    className="w-full"
                  >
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
        </>
      ) : (
        <FormField label="Name" required error={errors.label?.message}>
          {(aria) => (
            <Input
              {...aria}
              {...register('label')}
              maxLength={100}
              autoFocus
              disabled={busy}
              placeholder="For example, Grade 5 Blue"
            />
          )}
        </FormField>
      )}
      <FormActions
        busy={busy}
        busyLabel={isCreate ? 'Creating…' : undefined}
        submitLabel={isCreate ? 'Create delivery' : 'Save name'}
        onCancel={props.onCancel}
        showRequiredNote={isCreate}
      />
    </form>
  );
  if (!isCreate) return form;

  const course = available.courses.find(({ id }) => id === values.courseId);
  const requiredValues = [
    schoolId,
    course && !course.isFull,
    values.academicYear,
    values.label?.trim(),
  ];

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      {form}
      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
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
      </div>
    </div>
  );
}
