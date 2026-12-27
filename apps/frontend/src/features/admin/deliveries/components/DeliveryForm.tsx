import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { AsyncSelect } from '@/components/ui/async-select';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormActions } from '@/components/form/FormActions';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useSchoolSearch } from '@/features/admin/schools/queries';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import type { Delivery } from '../model/types';
import { deliveryFormSchema, type DeliveryFormValues } from '../model/schemas';
import { useCreateDelivery, useUpdateDeliveryLabel } from '../queries';
import { useAvailableCourses } from '../use-available-courses';
import { DeliveryCourseField } from './DeliveryCourseField';

/** Fits "2026-2027", so a wrong format is reported instead of being cut to a valid-looking year. */
const ACADEMIC_YEAR_MAX_LENGTH = 9;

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
  const schoolId = useWatch({ control, name: 'schoolId' });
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
        setError('courseId', { message: 'Choose a course.' });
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

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className="space-y-5"
    >
      <div>
        <h2 id="delivery-form-title" className="text-xl font-semibold">
          {delivery ? 'Rename delivery' : 'Create delivery'}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          {delivery
            ? 'Change the name shown for this delivery.'
            : 'Assign a published course to a school for an academic year.'}
        </p>
      </div>
      {isCreate && <UnsavedChangesGuard when={isDirty && !isSubmitting} />}
      {formError && <ActionError failure={formError} />}
      {delivery ? (
        <FormSection title="Delivery name">
          <FormField label="Name *" error={errors.label?.message}>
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
        </FormSection>
      ) : (
        <FormSection
          title="Delivery details"
          description="Check the school, course and academic year carefully. They can't be changed later."
        >
          <FormField label="School *" error={errors.schoolId?.message}>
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
          <FormField label="Academic year *" error={errors.academicYear?.message}>
            {(aria) => (
              <Input
                {...aria}
                {...register('academicYear')}
                maxLength={ACADEMIC_YEAR_MAX_LENGTH}
                disabled={busy}
                placeholder="2026-27"
              />
            )}
          </FormField>
          <FormField label="Delivery name *" error={errors.label?.message}>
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
        </FormSection>
      )}
      <FormActions
        busy={busy}
        submitLabel={delivery ? 'Save name' : 'Create delivery'}
        onCancel={props.onCancel}
      />
    </form>
  );
}
