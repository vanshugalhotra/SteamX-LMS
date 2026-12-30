import { useState } from 'react';
import { Power } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { cardClass } from '@/components/ui/card-styles';
import { cn } from '@/lib/utils';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormSection } from '@/components/form/FormSection';
import { StatusChoice } from '@/components/form/StatusChoice';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormActions } from '@/components/form/FormActions';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { NEW_SCHOOL_PALETTE, schoolPalette } from '../config/school-palettes';
import { getSchoolFieldGroups } from '../config/schools.config';
import { createSchoolSchema, editSchoolSchema, type SchoolFormValues } from '../model/schemas';
import type { School, SchoolInput } from '../model/types';
import { useCreateSchool, useUpdateSchool, useUpdateSchoolStatus } from '../queries';
import { SchoolDeactivationImpact } from './SchoolDeactivationImpact';
import { SchoolLivePreview } from './SchoolLivePreview';

const toNull = (value: string) => (value === '' ? null : value);

function toInput(values: SchoolFormValues): SchoolInput {
  return {
    name: values.name,
    city: values.city,
    state: values.state,
    postalCode: values.postalCode,
    country: values.country,
    // The API rejects empty strings for optional fields; null clears them.
    streetAddress: toNull(values.streetAddress),
    contactName: toNull(values.contactName),
    contactPhone: toNull(values.contactPhone),
    contactEmail: toNull(values.contactEmail),
  };
}

function toDefaults(school?: School): SchoolFormValues {
  return {
    code: school?.code ?? '',
    name: school?.name ?? '',
    city: school?.city ?? '',
    state: school?.state ?? '',
    postalCode: school?.postalCode ?? '',
    country: school?.country ?? '',
    streetAddress: school?.streetAddress ?? '',
    contactName: school?.contactName ?? '',
    contactPhone: school?.contactPhone ?? '',
    contactEmail: school?.contactEmail ?? '',
    status: school?.status ?? 'ACTIVE',
  };
}

interface SchoolFormProps {
  /** Present when editing. */
  school?: School;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: (school: School) => void;
  onCancel: () => void;
}

export function SchoolForm({ school, onDone, onCancel }: SchoolFormProps) {
  const create = useCreateSchool();
  const update = useUpdateSchool();
  const updateStatus = useUpdateSchoolStatus();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [confirmingStatus, setConfirmingStatus] = useState<School['status'] | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isDirty, isSubmitting, dirtyFields },
  } = useForm<SchoolFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(school ? editSchoolSchema(school.contactPhone) : createSchoolSchema),
    defaultValues: toDefaults(school),
    // A refetched school updates the fields the admin has not edited.
    values: school && toDefaults(school),
    resetOptions: { keepDirtyValues: true },
  });
  const values = useWatch({ control, defaultValue: toDefaults(school) });
  const previewValues: SchoolFormValues = { ...toDefaults(school), ...values };
  const palette = school
    ? schoolPalette({ id: school.id, status: previewValues.status })
    : NEW_SCHOOL_PALETTE;
  const requiredValues = [
    previewValues.name,
    ...(school ? [] : [previewValues.code]),
    previewValues.city,
    previewValues.state,
    previewValues.postalCode,
    previewValues.country,
  ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
  // The page behind an open dialog can't take focus either.
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(
    busy || confirmingStatus !== null,
  );

  const showError = (error: unknown) => {
    if (hasErrorCode(error, API_ERROR_CODE.SCHOOL_CODE_EXISTS)) {
      setError('code', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    const fieldErrors = getFieldErrors(error);
    const known = Object.keys(fieldErrors).filter((field) => field in toDefaults());
    if (known.length > 0) {
      for (const field of known) {
        setError(field as keyof SchoolFormValues, { message: fieldErrors[field] });
      }
      focusFirstError();
      return;
    }
    setFormError({ error });
  };

  const save = async (values: SchoolFormValues) => {
    if (busy) return;
    setFormError(null);
    try {
      if (school) {
        // Only what the admin changed, so newer changes made elsewhere are not overwritten.
        const changes: Partial<SchoolInput> = Object.fromEntries(
          Object.entries(toInput(values)).filter(
            ([field]) => dirtyFields[field as keyof SchoolInput],
          ),
        );
        const detailsChanged = Object.keys(changes).length > 0;
        if (!detailsChanged && !dirtyFields.status) {
          toast.info('No changes to save');
          return;
        }
        let saved = school;
        if (detailsChanged) {
          saved = await update.mutateAsync({ id: school.id, body: changes });
        }
        if (dirtyFields.status) {
          try {
            saved = await updateStatus.mutateAsync({ id: school.id, status: values.status });
          } catch (error) {
            if (!detailsChanged) throw error;
            // Details are already saved; only the status change is still unsaved.
            reset(toDefaults(saved), { keepDirtyValues: false });
            setValue('status', values.status, { shouldDirty: true });
            setFormError({ error, context: 'Details saved, but the status was not changed.' });
            return;
          }
        }
        reset(toDefaults(saved), { keepDirtyValues: false });
        toast.success('Changes saved');
        return;
      }
      const created = await create.mutateAsync({ code: values.code, ...toInput(values) });
      toast.success('School created');
      onDone?.(created);
    } catch (error) {
      showError(error);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (school && dirtyFields.status && values.status !== school.status) {
      setConfirmingStatus(values.status);
      return;
    }
    await save(values);
  });

  const activating = confirmingStatus === 'ACTIVE';

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        className={cn(cardClass, 'min-w-0')}
      >
        {formError && <ActionError failure={formError} className="mb-5" />}

        <div>
          {getSchoolFieldGroups(Boolean(school)).map((group) => (
            <FormSection
              key={group.id}
              title={group.title}
              description={group.description}
              icon={group.icon}
              iconClass={palette.tint}
            >
              <FormRenderer
                fields={group.fields}
                register={register}
                errors={errors}
                disabled={busy}
                control={control}
              />
            </FormSection>
          ))}
          {school && (
            <FormSection
              title="School status"
              description="Changes when you save the form."
              icon={Power}
              iconClass={palette.tint}
            >
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <StatusChoice
                    label="School status"
                    hideLabel
                    descriptions={{
                      ACTIVE: 'Its teachers and students can sign in.',
                      INACTIVE: 'Nobody from this school can sign in. Nothing is deleted.',
                    }}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={busy}
                  />
                )}
              />
            </FormSection>
          )}
        </div>

        <FormActions
          busy={busy}
          submitLabel={school ? 'Save changes' : 'Create school'}
          onCancel={onCancel}
          showRequiredNote
        />
      </form>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      <ConfirmDialog
        open={confirmingStatus !== null}
        tone={activating ? 'default' : 'danger'}
        title={`${activating ? 'Activate' : 'Deactivate'} ${school?.name ?? 'this school'}?`}
        description={
          activating
            ? 'Its active users will be able to sign in again.'
            : 'Its users will not be able to sign in until you activate it again. Nothing is deleted. Subscription dates keep running.'
        }
        confirmLabel={activating ? 'Save and activate' : 'Save and deactivate'}
        pending={busy}
        pendingLabel="Saving…"
        onConfirm={() => {
          void handleSubmit(save)().finally(() => {
            setConfirmingStatus(null);
          });
        }}
        onCancel={() => {
          setConfirmingStatus(null);
        }}
      >
        {school && confirmingStatus === 'INACTIVE' && (
          <SchoolDeactivationImpact schoolId={school.id} />
        )}
      </ConfirmDialog>

      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <SchoolLivePreview
          values={previewValues}
          isNew={!school}
          palette={palette}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
      </div>
    </div>
  );
}
