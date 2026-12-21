import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { AsyncOption } from '@/components/ui/async-select';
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
import { useCreateStudent, useUpdateUser, useUpdateUserStatus } from '../../users/queries';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { RenameSteamxIdDialog } from '../../users/components/RenameSteamxIdDialog';
import { getStudentFieldGroups } from '../config/students.config';
import { createStudentSchema, editStudentSchema, type StudentFormValues } from '../model/schemas';
import { Link } from 'react-router';
import { PATHS } from '@/lib/paths';
import { StudentDirectory } from './StudentDirectory';
import { StudentLivePreview } from './StudentLivePreview';

const toNull = (value: string) => (value === '' ? null : value);

function toDefaults(student?: User, schoolName = ''): StudentFormValues {
  return {
    name: student?.name ?? '',
    guardianName: student?.profile?.guardianName ?? '',
    classSectionId: student?.profile?.classSectionId ?? '',
    status: student?.status ?? 'ACTIVE',
    steamxId: student?.steamxId ?? '',
    schoolName,
    schoolId: student?.schoolId ?? '',
    password: '',
  };
}

interface StudentFormProps {
  /** Present when editing. */
  student?: User;
  schoolName?: string;
  classLabel?: string;
  onDone: () => void;
  onCancel: () => void;
}

export function StudentForm({
  student,
  schoolName,
  classLabel,
  onDone,
  onCancel,
}: StudentFormProps) {
  const create = useCreateStudent();
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();
  const createAttempt = useCreateAttemptId();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [selectedSchool, setSelectedSchool] = useState<AsyncOption | null>(null);
  const [selectedClass, setSelectedClass] = useState<AsyncOption | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(student ? editStudentSchema : createStudentSchema),
    defaultValues: toDefaults(student, schoolName),
  });

  // A class section belongs to one school, so choosing another school clears the class.
  const schoolId = useWatch({ control, name: 'schoolId' });
  useEffect(() => {
    if (!student) setValue('classSectionId', '');
  }, [schoolId, student, setValue]);

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
  const values = useWatch({ control, defaultValue: toDefaults(student, schoolName) });
  const requiredValues = student
    ? [values.name ?? '', values.classSectionId ?? '']
    : [
        values.name ?? '',
        values.schoolId ?? '',
        values.classSectionId ?? '',
        meetsPasswordRules(values.password ?? '') ? 'valid' : '',
      ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;
  const previewSchoolName =
    selectedSchool && selectedSchool.value === values.schoolId
      ? selectedSchool.label
      : values.schoolId === student?.schoolId
        ? (schoolName ?? '')
        : '';
  const previewClassLabel =
    selectedClass && selectedClass.value === values.classSectionId && values.classSectionId
      ? selectedClass.label
      : values.classSectionId === student?.profile?.classSectionId
        ? (classLabel ?? '')
        : '';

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
        setError(field as keyof StudentFormValues, { message: fieldErrors[field] });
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
      if (student) {
        await update.mutateAsync({
          id: student.id,
          // No email: the backend rejects it for students (FIELD_NOT_APPLICABLE).
          body: {
            name: values.name,
            guardianName: toNull(values.guardianName),
            classSectionId: values.classSectionId,
          },
        });
        if (values.status !== student.status) {
          try {
            await updateStatus.mutateAsync({ id: student.id, status: values.status });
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
          classSectionId: values.classSectionId,
          guardianName: toNull(values.guardianName),
          schoolId: values.schoolId,
        });
        createAttempt.renew();
        toast.success('Student created');
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      toast.success('Changes saved');
      onDone();
    } catch (error) {
      if (!student && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message(
          'Student was already created. The list has been refreshed. If you did not see the temporary password, reset the student’s password from the directory.',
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

        <p className="mb-4 text-xs text-gray-600">
          No class sections yet?{' '}
          <Link to={PATHS.admin.classSectionNew} className="font-medium text-coral-700 underline">
            Create one
          </Link>
          .
        </p>

        {getStudentFieldGroups(Boolean(student), classLabel)
          .filter((group) => group.fields.length > 0 || (student && group.id === 'account'))
          .map((group) => (
            <FormSection key={group.id} title={group.title} accent={group.accent}>
              {group.fields.length > 0 && (
                <FormRenderer
                  fields={group.fields}
                  register={register}
                  control={control}
                  errors={errors}
                  disabled={busy}
                  onAsyncSelectOption={(fieldName, option) => {
                    if (fieldName === 'schoolId') {
                      setSelectedSchool(option);
                    } else if (fieldName === 'classSectionId') {
                      setSelectedClass(option);
                    }
                  }}
                />
              )}
              {student && group.id === 'school' && (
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
              {student && group.id === 'account' && (
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <UserStatusSection
                      plural="students"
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
              {busy ? 'Saving…' : student ? 'Save changes' : 'Create student'}
            </Button>
          </div>
        </div>

        {student && (
          <RenameSteamxIdDialog
            user={student}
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
        <StudentLivePreview
          name={values.name ?? ''}
          steamxId={values.steamxId ?? ''}
          schoolName={previewSchoolName}
          classLabel={previewClassLabel}
          guardianName={values.guardianName ?? ''}
          status={student ? values.status : undefined}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
        <StudentDirectory currentId={student?.id} />
      </div>
    </div>
  );
}
