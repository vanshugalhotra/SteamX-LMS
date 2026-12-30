import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { AsyncOption } from '@/components/ui/async-select';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormSection } from '@/components/form/FormSection';
import type { ActionFailure } from '@/components/ui/error-state';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { getUserFieldErrors } from '../../users/model/form-errors';
import type { User } from '../../users/model/types';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import { useCreateTeacher } from '../../users/queries';
import { useSaveUser } from '../../users/use-save-user';
import { SameNameWarning } from '../../users/components/SameNameWarning';
import { UserFormShell } from '../../users/components/UserFormShell';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { TeacherDeliveriesPanel } from './TeacherDeliveriesPanel';
import { TeacherLivePreview } from './TeacherLivePreview';
import { getTeacherFieldGroups } from '../config/teachers.config';
import { createTeacherSchema, editTeacherSchema, type TeacherFormValues } from '../model/schemas';

const toNull = (value: string) => (value === '' ? null : value);

function toDefaults(teacher?: User, schoolName = '', presetSchoolId = ''): TeacherFormValues {
  return {
    name: teacher?.name ?? '',
    email: teacher?.email ?? '',
    primaryAssignment: teacher?.profile?.primaryAssignment ?? '',
    status: teacher?.status ?? 'ACTIVE',
    schoolName,
    schoolId: teacher?.schoolId ?? presetSchoolId,
    password: '',
  };
}

interface TeacherFormProps {
  /** Present when editing. */
  teacher?: User;
  schoolName?: string;
  /** School already chosen when adding a teacher. */
  presetSchool?: { id: string; name: string };
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
  onCancel: () => void;
}

export function TeacherForm({
  teacher,
  schoolName,
  presetSchool,
  onDone,
  onCancel,
}: TeacherFormProps) {
  const create = useCreateTeacher();
  const { saveUser, isSaving } = useSaveUser();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [selectedSchool, setSelectedSchool] = useState(presetSchool);
  // The name as it was when the admin left the field; a duplicate check runs on it.
  const [checkedName, setCheckedName] = useState('');
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<TeacherFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(teacher ? editTeacherSchema : createTeacherSchema),
    defaultValues: toDefaults(teacher, schoolName, presetSchool?.id),
  });

  // Newer server data (refetch, rename, late school name) updates only the untouched fields.
  // Not the `resetOptions` option: that would also keep edits through every other reset().
  useEffect(() => {
    if (teacher) reset(toDefaults(teacher, schoolName), { keepDirtyValues: true });
  }, [teacher, schoolName, reset]);

  const busy = isSubmitting || create.isPending || isSaving;
  // The page behind an open dialog can't take focus either.
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(
    busy || confirmingDeactivation,
  );
  const values = useWatch({
    control,
    defaultValue: toDefaults(teacher, schoolName, presetSchool?.id),
  });
  const requiredValues = teacher
    ? [values.name ?? '']
    : [
        values.name ?? '',
        values.schoolId ?? '',
        meetsPasswordRules(values.password ?? '') ? 'valid' : '',
      ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;
  const previewSchoolName =
    selectedSchool && selectedSchool.id === values.schoolId
      ? selectedSchool.name
      : (schoolName ?? '');

  const showError = (error: unknown) => {
    const fields = Object.keys(toDefaults()) as (keyof TeacherFormValues)[];
    const fieldErrors = getUserFieldErrors(error, fields);
    if (fieldErrors.length === 0) {
      // Includes password policy violations, one line per broken rule.
      setFormError({ error });
      return;
    }
    for (const { field, message } of fieldErrors) setError(field, { message });
    focusFirstError();
  };

  const save = async (values: TeacherFormValues) => {
    if (busy) return;
    setFormError(null);
    try {
      if (teacher) {
        const { statusError } = await saveUser(
          teacher,
          {
            name: values.name,
            email: toNull(values.email),
            primaryAssignment: toNull(values.primaryAssignment),
          },
          dirtyFields.status ? values.status : teacher.status,
        );
        if (statusError) {
          // Details are already saved; only the status change is still unsaved.
          reset({ ...values, status: teacher.status });
          setValue('status', values.status, { shouldDirty: true });
          setFormError({
            error: statusError,
            context: 'Details saved, but the status was not changed.',
          });
          return;
        }
      } else {
        const created = await create.mutateAsync({
          id: createAttempt.id,
          name: values.name,
          password: values.password,
          email: toNull(values.email),
          primaryAssignment: toNull(values.primaryAssignment),
          schoolId: values.schoolId,
        });
        createAttempt.renew();
        toast.success('Teacher created');
        // The new account would match its own name.
        setCheckedName('');
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      reset(values);
      toast.success('Changes saved');
    } catch (error) {
      if (!teacher && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message(
          'Teacher was already created. The list has been refreshed. If you did not see the temporary password, reset the teacher’s password from the teachers list.',
        );
        onDone?.();
        return;
      }
      showError(error);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (teacher?.status === 'ACTIVE' && values.status === 'INACTIVE') {
      setConfirmingDeactivation(true);
      return;
    }
    await save(values);
  });

  return (
    <UserFormShell
      role="teacher"
      user={teacher}
      formRef={formRef}
      formError={formError}
      busy={busy}
      hasUnsavedChanges={isDirty && !isSubmitting}
      onSubmit={onSubmit}
      onCancel={onCancel}
      onNameLeave={setCheckedName}
      deactivation={{
        open: confirmingDeactivation,
        onConfirm: () => {
          void handleSubmit(save)().finally(() => {
            setConfirmingDeactivation(false);
          });
        },
        onCancel: () => {
          setConfirmingDeactivation(false);
        },
      }}
      slip={{
        data: slip,
        onAddAnother: () => {
          setSlip(null);
          reset({
            ...toDefaults(),
            schoolId: getValues('schoolId'),
          });
        },
        onDone: () => {
          setSlip(null);
          onDone?.();
        },
      }}
      cards={teacher && <TeacherDeliveriesPanel teacherId={teacher.id} />}
      preview={
        <TeacherLivePreview
          userId={teacher?.id}
          name={values.name ?? ''}
          steamxId={teacher?.steamxId ?? ''}
          schoolName={previewSchoolName}
          email={values.email ?? ''}
          primaryAssignment={values.primaryAssignment ?? ''}
          status={teacher ? values.status : undefined}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
      }
    >
      {getTeacherFieldGroups(Boolean(teacher), presetSchool?.name)
        .filter((group) => group.fields.length > 0 || (teacher && group.id === 'account'))
        .map((group) => (
          <FormSection
            key={group.id}
            title={group.title}
            description={group.description}
            icon={group.icon}
          >
            {group.fields.length > 0 && (
              <FormRenderer
                fields={group.fields}
                register={register}
                errors={errors}
                disabled={busy}
                control={control}
                onAsyncSelectOption={(fieldName, option: AsyncOption) => {
                  if (fieldName === 'schoolId') {
                    setSelectedSchool({ id: option.value, name: option.label });
                  }
                }}
              />
            )}
            {!teacher && !busy && group.id === 'basic' && (
              <SameNameWarning
                role="teacher"
                schoolId={values.schoolId ?? ''}
                name={checkedName}
              />
            )}
            {teacher && group.id === 'account' && (
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <UserStatusSection
                    plural="teachers"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={busy}
                  />
                )}
              />
            )}
          </FormSection>
        ))}
    </UserFormShell>
  );
}
