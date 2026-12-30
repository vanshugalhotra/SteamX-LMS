import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { UsersRound } from 'lucide-react';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormActions } from '@/components/form/FormActions';
import { FormSection } from '@/components/form/FormSection';
import { avatarTone } from '@/components/ui/avatar-tones';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { API_ERROR_CODE, getErrorMessage, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { cn } from '@/lib/utils';
import { getClassSectionFields } from '../config/class-sections.config';
import {
  createClassSectionSchema,
  editClassSectionSchema,
  type ClassSectionFormValues,
} from '../model/schemas';
import type { ClassSection } from '../model/types';
import { useCreateClassSection, useUpdateClassSection } from '../queries';
import { ClassSectionDeleteCard } from './ClassSectionDeleteCard';
import { ClassSectionLivePreview } from './ClassSectionLivePreview';

interface ClassSectionFormProps {
  section?: ClassSection;
  schoolName?: string;
  /** School already chosen when adding a class section. */
  presetSchool?: { id: string; name: string };
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
  onCancel: () => void;
}

export function ClassSectionForm({
  section,
  schoolName = '',
  presetSchool,
  onDone,
  onCancel,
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

  // A new class has no colour of its own yet.
  const tone = avatarTone(section?.id ?? 'class');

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
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-6">
        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            void onSubmit(e);
          }}
          className={cn(cardClass, 'min-w-0')}
        >
          {formError && <ActionError failure={formError} className="mb-5" />}
          <FormSection title="Class details" icon={UsersRound} iconClass={tone.tint}>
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
        {section && <ClassSectionDeleteCard section={section} />}
      </div>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <ClassSectionLivePreview
          className={values.className ?? ''}
          sectionName={values.sectionName ?? ''}
          schoolName={previewSchoolName}
          isEdit={Boolean(section)}
          tone={tone}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
      </div>
    </div>
  );
}
