import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { AsyncOption } from '@/components/ui/async-select';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { cardClass } from '@/components/ui/card-styles';
import { cn } from '@/lib/utils';
import { FormSection } from '@/components/form/FormSection';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormActions } from '@/components/form/FormActions';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { PATHS } from '@/lib/paths';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import type { User } from '../../users/model/types';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import { CredentialSlipDialog } from '../../users/components/CredentialSlip';
import { useCreateTeacher, useUpdateUser, useUpdateUserStatus } from '../../users/queries';
import { UserAccountActions } from '../../users/components/UserAccountActions';
import { SameNameWarning } from '../../users/components/SameNameWarning';
import { DEACTIVATE_DESCRIPTION } from '../../users/model/deactivation';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { TeacherDeliveriesPanel } from './TeacherDeliveriesPanel';
import { TeacherDirectory } from './TeacherDirectory';
import { TeacherLivePreview } from './TeacherLivePreview';
import { RenameSteamxIdDialog } from '../../users/components/RenameSteamxIdDialog';
import { getTeacherFieldGroups } from '../config/teachers.config';
import { createTeacherSchema, editTeacherSchema, type TeacherFormValues } from '../model/schemas';

const toNull = (value: string) => (value === '' ? null : value);

function toDefaults(teacher?: User, schoolName = '', presetSchoolId = ''): TeacherFormValues {
  return {
    name: teacher?.name ?? '',
    email: teacher?.email ?? '',
    primaryAssignment: teacher?.profile?.primaryAssignment ?? '',
    status: teacher?.status ?? 'ACTIVE',
    steamxId: teacher?.steamxId ?? '',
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
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [selectedSchool, setSelectedSchool] = useState(presetSchool);
  // The name as it was when the admin left the field; a duplicate check runs on it.
  const [checkedName, setCheckedName] = useState('');
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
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

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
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
    if (
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_REQUIRED) ||
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_INACTIVE)
    ) {
      setError('schoolId', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    if (hasErrorCode(error, API_ERROR_CODE.EMAIL_TAKEN)) {
      setError('email', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    const fieldErrors = getFieldErrors(error);
    const known = Object.keys(fieldErrors).filter((field) => field in toDefaults());
    if (known.length > 0) {
      for (const field of known) {
        setError(field as keyof TeacherFormValues, { message: fieldErrors[field] });
      }
      focusFirstError();
      return;
    }
    // Includes password policy violations, one line per broken rule.
    setFormError({ error });
  };

  const save = async (values: TeacherFormValues) => {
    if (busy) return;
    setFormError(null);
    try {
      if (teacher) {
        await update.mutateAsync({
          id: teacher.id,
          body: {
            name: values.name,
            email: toNull(values.email),
            primaryAssignment: toNull(values.primaryAssignment),
          },
        });
        if (dirtyFields.status && values.status !== teacher.status) {
          try {
            await updateStatus.mutateAsync({ id: teacher.id, status: values.status });
          } catch (error) {
            // Details are already saved; only the status change is still unsaved.
            reset({ ...values, status: teacher.status });
            setValue('status', values.status, { shouldDirty: true });
            setFormError({ error, context: 'Details saved, but the status was not changed.' });
            return;
          }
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
          'Teacher was already created. The list has been refreshed. If you did not see the temporary password, reset the teacher’s password from the directory.',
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
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-4">
        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            void onSubmit(e);
          }}
          onBlur={(e) => {
            if (e.target instanceof HTMLInputElement && e.target.name === 'name') {
              setCheckedName(e.target.value.trim());
            }
          }}
          className={cn(cardClass, 'min-w-0')}
        >
          {formError && <ActionError failure={formError} className="mb-5" />}

          {getTeacherFieldGroups(Boolean(teacher), presetSchool?.name)
            .filter((group) => group.fields.length > 0 || (teacher && group.id === 'account'))
            .map((group) => (
              <FormSection key={group.id} title={group.title} icon={group.icon}>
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
                {teacher && group.id === 'school' && (
                  <div className="mb-5 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setRenameDialogOpen(true);
                      }}
                    >
                      Rename SteamX ID
                    </Button>
                    <CopyButton value={teacher.steamxId} label="SteamX ID" showText />
                  </div>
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

          <FormActions
            busy={busy}
            submitLabel={teacher ? 'Save changes' : 'Create teacher'}
            onCancel={onCancel}
            showRequiredNote
          />
        </form>
        {teacher && <TeacherDeliveriesPanel teacherId={teacher.id} />}
        {teacher && (
          <UserAccountActions user={teacher} resource="Teacher" listPath={PATHS.admin.teachers} />
        )}
      </div>
      {teacher && (
        <RenameSteamxIdDialog
          user={teacher}
          open={renameDialogOpen}
          onClose={() => {
            setRenameDialogOpen(false);
          }}
        />
      )}
      <CredentialSlipDialog
        data={slip}
        onAddAnother={() => {
          setSlip(null);
          reset({
            ...toDefaults(),
            schoolId: getValues('schoolId'),
          });
        }}
        onDone={() => {
          setSlip(null);
          onDone?.();
        }}
      />
      {/* Once the slip shows, the account exists and the slip has its own guard. */}
      {slip === null && <UnsavedChangesGuard when={isDirty && !isSubmitting} />}
      <ConfirmDialog
        open={confirmingDeactivation}
        tone="danger"
        title={`Deactivate ${teacher?.name ?? 'this teacher'}?`}
        description={DEACTIVATE_DESCRIPTION.teacher}
        confirmLabel="Save and deactivate"
        pending={busy}
        pendingLabel="Saving…"
        onConfirm={() => {
          void handleSubmit(save)().finally(() => {
            setConfirmingDeactivation(false);
          });
        }}
        onCancel={() => {
          setConfirmingDeactivation(false);
        }}
      />
      <div className="min-w-0 space-y-5 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <TeacherLivePreview
          userId={teacher?.id}
          name={values.name ?? ''}
          steamxId={values.steamxId ?? ''}
          schoolName={previewSchoolName}
          email={values.email ?? ''}
          primaryAssignment={values.primaryAssignment ?? ''}
          status={teacher ? values.status : undefined}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
        {teacher && <TeacherDirectory currentId={teacher.id} />}
      </div>
    </div>
  );
}
