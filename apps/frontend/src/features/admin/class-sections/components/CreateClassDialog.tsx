/** Adds a class without leaving the student form. */
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormActions } from '@/components/form/FormActions';
import { FormRenderer } from '@/components/form/FormRenderer';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { Modal } from '@/components/ui/modal';
import { API_ERROR_CODE, getErrorMessage, hasErrorCode } from '@/lib/api-errors';
import { getClassSectionFields } from '../config/class-sections.config';
import { createClassSectionSchema, type ClassSectionFormValues } from '../model/schemas';
import type { ClassSection } from '../model/types';
import { useCreateClassSection } from '../queries';

// The school is already chosen in the student form.
const FIELDS = getClassSectionFields(false).filter((field) => field.name !== 'schoolId');

interface CreateClassDialogProps {
  schoolId: string;
  schoolName: string;
  onClose: () => void;
  onCreated: (section: ClassSection) => void;
}

export function CreateClassDialog({
  schoolId,
  schoolName,
  onClose,
  onCreated,
}: CreateClassDialogProps) {
  const create = useCreateClassSection();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClassSectionFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(createClassSectionSchema),
    defaultValues: { schoolId, schoolName, className: '', sectionName: '' },
  });

  const onSubmit = handleSubmit(async ({ className, sectionName }) => {
    setFormError(null);
    try {
      // An empty section is not sent, so the backend applies its default ("All").
      const section = await create.mutateAsync({
        schoolId,
        className,
        ...(sectionName && { sectionName }),
      });
      toast.success('Class section created');
      onCreated(section);
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.CLASS_SECTION_EXISTS)) {
        setError('className', { message: getErrorMessage(error) });
        return;
      }
      setFormError({ error });
    }
  });

  return (
    <Modal
      open
      title="Create a class"
      description={schoolName && `In ${schoolName}`}
      locked={isSubmitting}
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        {formError && <ActionError failure={formError} className="mb-4" />}
        <FormRenderer
          fields={FIELDS}
          register={register}
          control={control}
          errors={errors}
          disabled={isSubmitting}
        />
        <FormActions busy={isSubmitting} submitLabel="Create class" onCancel={onClose} />
      </form>
    </Modal>
  );
}
