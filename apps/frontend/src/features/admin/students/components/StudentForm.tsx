import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormActions } from '@/components/form/FormActions';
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

function toDefaults(student?: User, schoolName = '', fixedSchoolId = ''): StudentFormValues {
  return {
    name: student?.name ?? '',
    guardianName: student?.profile?.guardianName ?? '',
    classSectionId: student?.profile?.classSectionId ?? '',
    status: student?.status ?? 'ACTIVE',
    steamxId: student?.steamxId ?? '',
    schoolName,
    schoolId: student?.schoolId ?? fixedSchoolId,
    password: '',
  };
}

/** Teacher mode: create inside one delivery, optionally enrolling the new student. */
export interface StudentDeliveryContext {
  schoolId: string;
  /** Why enrollment is unavailable (inactive delivery / expired subscription), else null. */
  enrollBlockReason: string | null;
  /** Enrolls the new student in the delivery; rejects with the API error. */
  enrollStudent: (studentId: string) => Promise<unknown>;
  onChanged: () => void;
}

interface StudentFormProps {
  delivery?: StudentDeliveryContext;
  /** Present when editing. */
  student?: User;
  schoolName?: string;
  classLabel?: string;
  onDone: () => void;
  onCancel: () => void;
}

export function StudentForm({
  delivery,
  student,
  schoolName,
  classLabel,
  onDone,
  onCancel,
}: StudentFormProps) {
  const create = useCreateStudent();
  const [enroll, setEnroll] = useState(true);
  const canEnroll = delivery?.enrollBlockReason === null;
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
    mode: 'onTouched',
    resolver: zodResolver(student ? editStudentSchema : createStudentSchema),
    defaultValues: toDefaults(student, schoolName, delivery?.schoolId),
  });

  // A class section belongs to one school, so choosing another school clears the class.
  const schoolId = useWatch({ control, name: 'schoolId' });
  useEffect(() => {
    if (!student) setValue('classSectionId', '');
  }, [schoolId, student, setValue]);

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
  const values = useWatch({
    control,
    defaultValue: toDefaults(student, schoolName, delivery?.schoolId),
  });
  const requiredValues = student
    ? [values.name ?? '', values.classSectionId ?? '']
    : [
        values.name ?? '',
        ...(delivery ? [] : [values.schoolId ?? '']),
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
          schoolId: delivery?.schoolId ?? values.schoolId,
        });
        createAttempt.renew();
        let enrollFailure: string | null = null;
        if (delivery) {
          if (enroll && canEnroll) {
            try {
              await delivery.enrollStudent(created.id);
            } catch (error) {
              enrollFailure = getErrorMessage(error);
            }
          }
          delivery.onChanged();
        }
        if (enrollFailure) {
          // The student exists; say so rather than implying the whole action failed.
          toast.error(
            `Student created, but enrolling them in this delivery failed: ${enrollFailure} You can enroll them from the roster search.`,
          );
        } else {
          toast.success(
            delivery && enroll && canEnroll ? 'Student created and enrolled' : 'Student created',
          );
        }
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      toast.success('Changes saved');
      onDone();
    } catch (error) {
      if (!student && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        delivery?.onChanged();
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

        {!delivery && (
          <p className="mb-4 text-xs text-gray-600">
            No class sections yet?{' '}
            <Link to={PATHS.admin.classSectionNew} className="font-medium text-coral-700 underline">
              Create one
            </Link>
            .
          </p>
        )}

        {getStudentFieldGroups(Boolean(student), classLabel, Boolean(delivery))
          .filter((group) => group.fields.length > 0 || (student && group.id === 'account'))
          .map((group) => (
            <FormSection key={group.id} title={group.title}>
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

        {delivery && (
          <div className="mb-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={enroll && canEnroll}
                disabled={busy || !canEnroll}
                onChange={(event) => {
                  setEnroll(event.target.checked);
                }}
              />
              Enroll in this delivery
            </label>
            {delivery.enrollBlockReason && (
              <p className="mt-1 text-xs text-gray-600">{delivery.enrollBlockReason}</p>
            )}
          </div>
        )}

        <FormActions
          busy={busy}
          submitLabel={student ? 'Save changes' : 'Create student'}
          onCancel={onCancel}
          showRequiredNote
        />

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
        {!delivery && <StudentDirectory currentId={student?.id} />}
      </div>
    </div>
  );
}
