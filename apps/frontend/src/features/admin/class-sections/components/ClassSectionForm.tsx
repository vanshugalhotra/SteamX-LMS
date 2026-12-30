import { useEffect, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { UsersRound } from 'lucide-react';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormActions } from '@/components/form/FormActions';
import { FormSection } from '@/components/form/FormSection';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { API_ERROR_CODE, getErrorMessage, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { getClassSectionFields } from '../config/class-sections.config';
import {
  createClassSectionSchema,
  editClassSectionSchema,
  type ClassSectionFormValues,
} from '../model/schemas';
import type { ClassSection } from '../model/types';
import { useCreateClassSection, useUpdateClassSection } from '../queries';
import { ClassSectionFormGrid } from './ClassSectionFormLayout';
import { ClassSectionLivePreview } from './ClassSectionLivePreview';

interface ClassSectionFormProps {
  section?: ClassSection;
  schoolName?: string;
  /** School already chosen when adding a class section. */
  presetSchool?: { id: string; name: string };
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
  onCancel: () => void;
  actions?: ReactNode;
}

export function ClassSectionForm({
  section,
  schoolName = '',
  presetSchool,
  onDone,
  onCancel,
  actions,
}: ClassSectionFormProps) {
  const create = useCreateClassSection();
  const update = useUpdateClassSection();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [selectedSchool, setSelectedSchool] = useState<{ value: string; label: string } | null>(
    presetSchool ? { value: presetSchool.id, label: presetSchool.name } : null,
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ClassSectionFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(section ? editClassSectionSchema : createClassSectionSchema),
    defaultValues: {
      schoolId: section?.schoolId ?? presetSchool?.id ?? '',
      className: section?.className ?? '',
      sectionName: section?.sectionName ?? '',
      schoolName,
    },
  });

  // Newer server data (refetch, rename, late school name) updates only the untouched fields.
  useEffect(() => {
    if (!section) return;
    const { schoolId, className, sectionName } = section;
    reset({ schoolId, className, sectionName, schoolName }, { keepDirtyValues: true });
  }, [section, schoolName, reset]);

  const busy = isSubmitting || create.isPending || update.isPending;
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(busy);
  const values = useWatch({ control });
  const requiredValues = section
    ? [values.className ?? '', values.sectionName ?? '']
    : [values.schoolId ?? '', values.className ?? ''];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;
  const previewSchoolName =
    selectedSchool && selectedSchool.value === values.schoolId
      ? selectedSchool.label
      : section && values.schoolId === section.schoolId
        ? schoolName
        : '';

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    setFormError(null);
    try {
      if (section) {
        await update.mutateAsync({
          id: section.id,
          body: { className: values.className, sectionName: values.sectionName },
        });
        reset(values);
        toast.success('Changes saved');
        return;
      }
      // An empty section is not sent, so the backend applies its default ("All").
      const payload = { schoolId: values.schoolId, className: values.className };
      await create.mutateAsync(
        values.sectionName ? { ...payload, sectionName: values.sectionName } : payload,
      );
      toast.success('Class section created');
      onDone?.();
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.CLASS_SECTION_EXISTS)) {
        setError('className', { message: getErrorMessage(error) });
        focusFirstError();
        return;
      }
      setFormError({ error });
    }
  });

  return (
    <ClassSectionFormGrid
      currentId={section?.id}
      showDirectory={Boolean(section)}
      preview={
        <ClassSectionLivePreview
          className={values.className ?? ''}
          sectionName={values.sectionName ?? ''}
          schoolName={previewSchoolName}
          isEdit={Boolean(section)}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
      }
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        {formError && <ActionError failure={formError} className="mb-5" />}
        <FormSection title="Class details" icon={UsersRound}>
          <FormRenderer
            fields={getClassSectionFields(Boolean(section), presetSchool?.name)}
            register={register}
            control={control}
            errors={errors}
            disabled={busy}
            onAsyncSelectOption={(fieldName, option) => {
              if (fieldName === 'schoolId') setSelectedSchool(option);
            }}
          />
        </FormSection>
        <FormActions
          busy={busy}
          submitLabel={section ? 'Save changes' : 'Add class section'}
          onCancel={onCancel}
          showRequiredNote
        />
      </form>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      {actions}
    </ClassSectionFormGrid>
  );
}
