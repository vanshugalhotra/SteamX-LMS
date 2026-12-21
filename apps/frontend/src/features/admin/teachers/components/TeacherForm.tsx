import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { AsyncOption } from '@/components/ui/async-select';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  API_ERROR_CODE,
  getErrorMessage,
  getErrorMessages,
  getFieldErrors,
  hasErrorCode,
} from '@/lib/api-errors';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import type { User } from '../../users/model/types';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import { CredentialSlipDialog } from '../../users/components/CredentialSlip';
import { useCreateTeacher, useUpdateUser, useUpdateUserStatus } from '../../users/queries';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { TeacherDirectory } from './TeacherDirectory';
import { TeacherLivePreview } from './TeacherLivePreview';
import { RenameSteamxIdDialog } from '../../users/components/RenameSteamxIdDialog';
import { getTeacherFieldGroups } from '../config/teachers.config';
import { createTeacherSchema, editTeacherSchema, type TeacherFormValues } from '../model/schemas';

const toNull = (value: string) => (value === '' ? null : value);

function toDefaults(teacher?: User, schoolName = ''): TeacherFormValues {
  return {
    name: teacher?.name ?? '',
    email: teacher?.email ?? '',
    primaryAssignment: teacher?.profile?.primaryAssignment ?? '',
    status: teacher?.status ?? 'ACTIVE',
    steamxId: teacher?.steamxId ?? '',
    schoolName,
    schoolId: teacher?.schoolId ?? '',
    password: '',
  };
}

interface TeacherFormProps {
  /** Present when editing. */
  teacher?: User;
  schoolName?: string;
  onDone: () => void;
  onCancel: () => void;
}

export function TeacherForm({ teacher, schoolName, onDone, onCancel }: TeacherFormProps) {
  const create = useCreateTeacher();
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();
  const createAttempt = useCreateAttemptId();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [selectedSchool, setSelectedSchool] = useState<{ id: string; name: string } | null>(null);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<TeacherFormValues>({
    resolver: zodResolver(teacher ? editTeacherSchema : createTeacherSchema),
    defaultValues: toDefaults(teacher, schoolName),
  });

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
  const values = useWatch({ control, defaultValue: toDefaults(teacher, schoolName) });
  const requiredValues = teacher
    ? [values.name ?? '']
    : [
        values.name ?? '',
        values.schoolId ?? '',
        meetsPasswordRules(values.password ?? '') ? 'valid' : '',
      ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;
  const previewSchoolName =
    selectedSchool?.id === values.schoolId && selectedSchool
      ? selectedSchool.name
      : (schoolName ?? '');

  const showError = (error: unknown) => {
    if (
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_REQUIRED) ||
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_INACTIVE)
    ) {
      setError('schoolId', { message: getErrorMessage(error) });
      setFocus('schoolId');
      return;
    }
    const fieldErrors = getFieldErrors(error);
    const known = Object.keys(fieldErrors).filter((field) => field in toDefaults());
    if (known.length > 0) {
      for (const field of known) {
        setError(field as keyof TeacherFormValues, { message: fieldErrors[field] });
      }
      return;
    }
    // Includes password policy violations, one line per broken rule.
    setFormErrors(getErrorMessages(error));
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    setFormErrors([]);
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
        if (values.status !== teacher.status) {
          try {
            await updateStatus.mutateAsync({ id: teacher.id, status: values.status });
          } catch (error) {
            // Details are already saved; only the status change failed.
            setFormErrors([
              `Details saved, but the status was not changed. ${getErrorMessage(error)}`,
            ]);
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
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      toast.success('Changes saved');
      onDone();
    } catch (error) {
      if (!teacher && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message(
          'Teacher was already created. The list has been refreshed. If you did not see the temporary password, reset the teacher’s password from the directory.',
        );
        onDone();
        return;
      }
      showError(error);
    }
  });

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <form
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        className="relative min-w-0 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6"
      >
        <FormAccentBar />
        {formErrors.length > 0 && (
          <Alert className="mb-5">
            {formErrors.length === 1 ? (
              formErrors[0]
            ) : (
              <ul className="list-disc pl-4">
                {formErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        {getTeacherFieldGroups(Boolean(teacher))
          .filter((group) => group.fields.length > 0 || (teacher && group.id === 'account'))
          .map((group) => (
            <FormSection key={group.id} title={group.title} accent={group.accent}>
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
                <div className="mt-4">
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
                </div>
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-5">
          <p className="text-xs text-gray-600">
            <span className="text-coral-600">*</span> Required fields
          </p>
          <div className="ml-auto flex gap-3">
            <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : teacher ? 'Save changes' : 'Create teacher'}
            </Button>
          </div>
        </div>
        {teacher && (
          <RenameSteamxIdDialog
            user={teacher}
            open={renameDialogOpen}
            onClose={() => {
              setRenameDialogOpen(false);
            }}
            onSuccess={onDone}
          />
        )}
        <CredentialSlipDialog
          data={slip}
          onDone={() => {
            setSlip(null);
            onDone();
          }}
        />
      </form>
      <div className="min-w-0 space-y-5 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <TeacherLivePreview
          name={values.name ?? ''}
          steamxId={values.steamxId ?? ''}
          schoolName={previewSchoolName}
          email={values.email ?? ''}
          primaryAssignment={values.primaryAssignment ?? ''}
          status={teacher ? values.status : undefined}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
        <TeacherDirectory currentId={teacher?.id} />
      </div>
    </div>
  );
}
