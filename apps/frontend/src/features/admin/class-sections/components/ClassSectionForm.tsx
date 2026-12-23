import { useEffect, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { FormActions } from '@/components/form/FormActions';
import {
  API_ERROR_CODE,
  getErrorMessage,
  getErrorMessageWithRef,
  hasErrorCode,
} from '@/lib/api-errors';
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
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
  onCancel: () => void;
  actions?: ReactNode;
}

export function ClassSectionForm({
  section,
  schoolName = '',
  onDone,
  onCancel,
  actions,
}: ClassSectionFormProps) {
  const create = useCreateClassSection();
  const update = useUpdateClassSection();
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedSchool, setSelectedSchool] = useState<{ value: string; label: string } | null>(
    null,
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    resetField,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ClassSectionFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(section ? editClassSectionSchema : createClassSectionSchema),
    defaultValues: {
      schoolId: section?.schoolId ?? '',
      className: section?.className ?? '',
      sectionName: section?.sectionName ?? '',
      schoolName,
    },
  });

  // Read-only field; the school name can load after the section.
  useEffect(() => {
    resetField('schoolName', { defaultValue: schoolName });
  }, [schoolName, resetField]);

  const busy = isSubmitting || create.isPending || update.isPending;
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
        return;
      }
      setFormError(getErrorMessageWithRef(error));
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
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        {formError && <Alert className="mb-5">{formError}</Alert>}
        <FormRenderer
          fields={getClassSectionFields(Boolean(section))}
          register={register}
          control={control}
          errors={errors}
          disabled={busy}
          onAsyncSelectOption={(fieldName, option) => {
            if (fieldName === 'schoolId') setSelectedSchool(option);
          }}
        />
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
