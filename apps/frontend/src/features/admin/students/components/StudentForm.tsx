import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormActions } from '@/components/form/FormActions';
import type { AsyncOption } from '@/components/ui/async-select';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import type { User } from '../../users/model/types';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import { CredentialSlipDialog } from '../../users/components/CredentialSlip';
import { useCreateStudent, useUpdateUser, useUpdateUserStatus } from '../../users/queries';
import { UserAccountActions } from '../../users/components/UserAccountActions';
import { SameNameWarning } from '../../users/components/SameNameWarning';
import { DEACTIVATE_DESCRIPTION } from '../../users/model/deactivation';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { RenameSteamxIdDialog } from '../../users/components/RenameSteamxIdDialog';
import { getStudentFieldGroups } from '../config/students.config';
import { createStudentSchema, editStudentSchema, type StudentFormValues } from '../model/schemas';
import { PATHS } from '@/lib/paths';
import { CreateClassDialog } from '../../class-sections/components/CreateClassDialog';
import { classSectionLabel } from '../../class-sections/model/types';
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
  /** False while the delivery is inactive or has no current subscription. */
  canEnroll: boolean;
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
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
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
  const canEnroll = delivery?.canEnroll ?? false;
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  // The account exists but enrolling it failed; the slip offers to try only that again.
  const [notEnrolled, setNotEnrolled] = useState<{ studentId: string; error: unknown } | null>(
    null,
  );
  const [retryingEnroll, setRetryingEnroll] = useState(false);
  // The name as it was when the admin left the field; a duplicate check runs on it.
  const [checkedName, setCheckedName] = useState('');
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);
  const [selectedSchool, setSelectedSchool] = useState<AsyncOption | null>(null);
  const [creatingClass, setCreatingClass] = useState(false);
  const [selectedClass, setSelectedClass] = useState<AsyncOption | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<StudentFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(student ? editStudentSchema : createStudentSchema),
    defaultValues: toDefaults(student, schoolName, delivery?.schoolId),
  });

  // Newer server data (refetch, rename, late school name) updates only the untouched fields.
  // Not the `resetOptions` option: that would also keep edits through every other reset().
  useEffect(() => {
    if (student) reset(toDefaults(student, schoolName), { keepDirtyValues: true });
  }, [student, schoolName, reset]);

  const schoolId = useWatch({ control, name: 'schoolId' });

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
  // The page behind an open dialog can't take focus either.
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(
    busy || confirmingDeactivation,
  );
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

  const classChanged =
    student !== undefined &&
    Boolean(values.classSectionId) &&
    values.classSectionId !== student.profile?.classSectionId;

  const showError = (error: unknown) => {
    if (
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_REQUIRED) ||
      hasErrorCode(error, API_ERROR_CODE.SCHOOL_INACTIVE)
    ) {
      setError('schoolId', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    const fieldErrors = getFieldErrors(error);
    const known = Object.keys(fieldErrors).filter((field) => field in toDefaults());
    if (known.length > 0) {
      for (const field of known) {
        setError(field as keyof StudentFormValues, { message: fieldErrors[field] });
      }
      focusFirstError();
      return;
    }
    // Includes password policy violations, one line per broken rule.
    setFormError({ error });
  };

  const retryEnroll = async () => {
    if (!delivery || !notEnrolled) return;
    const { studentId } = notEnrolled;
    setRetryingEnroll(true);
    try {
      await delivery.enrollStudent(studentId);
      setNotEnrolled(null);
      toast.success('Student enrolled');
    } catch (error) {
      setNotEnrolled({ studentId, error });
    } finally {
      setRetryingEnroll(false);
    }
  };

  const save = async (values: StudentFormValues) => {
    if (busy) return;
    setFormError(null);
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
        if (dirtyFields.status && values.status !== student.status) {
          try {
            await updateStatus.mutateAsync({ id: student.id, status: values.status });
          } catch (error) {
            // Details are already saved; only the status change is still unsaved.
            reset({ ...values, status: student.status });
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
          classSectionId: values.classSectionId,
          guardianName: toNull(values.guardianName),
          schoolId: delivery?.schoolId ?? values.schoolId,
        });
        createAttempt.renew();
        let result = 'Student created';
        if (delivery) {
          if (enroll && canEnroll) {
            try {
              await delivery.enrollStudent(created.id);
              result = 'Student created and enrolled';
            } catch (error) {
              setNotEnrolled({ studentId: created.id, error });
            }
          }
          delivery.onChanged();
        }
        toast.success(result);
        // The new account would match its own name.
        setCheckedName('');
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      reset(values);
      toast.success('Changes saved');
    } catch (error) {
      if (!student && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        delivery?.onChanged();
        toast.message(
          delivery
            ? 'Student was already created, but may not be enrolled. Find them under “Add students” and enroll them. If you did not see the temporary password, reset it after enrolling.'
            : 'Student was already created. The list has been refreshed. If you did not see the temporary password, reset the student’s password from the directory.',
        );
        onDone?.();
        return;
      }
      showError(error);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (student?.status === 'ACTIVE' && values.status === 'INACTIVE') {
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
          className="relative min-w-0 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6"
        >
          <FormAccentBar />
          {formError && <ActionError failure={formError} className="mb-5" />}

          {getStudentFieldGroups(
            Boolean(student),
            selectedClass?.label ?? classLabel,
            Boolean(delivery),
          )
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
                    onAsyncSelectChange={(fieldName, value) => {
                      // A class section belongs to one school.
                      if (fieldName === 'schoolId' && value !== schoolId) {
                        setValue('classSectionId', '');
                      }
                    }}
                  />
                )}
                {!student && !delivery && schoolId && group.id === 'school' && (
                  <p className="mb-4 text-xs text-gray-600">
                    Class not in the list?{' '}
                    <button
                      type="button"
                      disabled={busy}
                      className="font-medium text-coral-700 underline"
                      onClick={() => {
                        setCreatingClass(true);
                      }}
                    >
                      Create a class
                    </button>
                  </p>
                )}
                {classChanged && group.id === 'school' && (
                  <Alert variant="warning">This does not change the student’s deliveries.</Alert>
                )}
                {student && group.id === 'school' && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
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
                    <CopyButton value={student.steamxId} label="SteamX ID" showText />
                  </div>
                )}
                {!student && !delivery && !busy && group.id === 'basic' && (
                  <SameNameWarning
                    role="student"
                    schoolId={values.schoolId ?? ''}
                    name={checkedName}
                  />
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
            </div>
          )}

          <FormActions
            busy={busy}
            submitLabel={student ? 'Save changes' : 'Create student'}
            onCancel={onCancel}
            showRequiredNote
          />
        </form>
        {student && (
          <UserAccountActions user={student} resource="Student" listPath={PATHS.admin.students} />
        )}
      </div>
      {student && (
        <RenameSteamxIdDialog
          user={student}
          open={renameDialogOpen}
          onClose={() => {
            setRenameDialogOpen(false);
          }}
        />
      )}
      <CredentialSlipDialog
        data={slip}
        note={
          notEnrolled ? (
            <Alert
              variant="warning"
              title="Account created, but not enrolled in this delivery."
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={retryingEnroll}
                  onClick={() => void retryEnroll()}
                >
                  Try again
                </Button>
              }
            >
              {getErrorMessage(notEnrolled.error)}
            </Alert>
          ) : delivery ? undefined : (
            'Not in any course yet. Add this student to a delivery.'
          )
        }
        onAddAnother={() => {
          setSlip(null);
          setNotEnrolled(null);
          reset({
            ...toDefaults(),
            schoolId: getValues('schoolId'),
            classSectionId: getValues('classSectionId'),
          });
        }}
        onDone={() => {
          setSlip(null);
          onDone?.();
        }}
      />
      {creatingClass && (
        <CreateClassDialog
          schoolId={schoolId}
          schoolName={previewSchoolName}
          onClose={() => {
            setCreatingClass(false);
          }}
          onCreated={(section) => {
            setSelectedClass({ value: section.id, label: classSectionLabel(section) });
            setValue('classSectionId', section.id, { shouldDirty: true, shouldValidate: true });
            setCreatingClass(false);
          }}
        />
      )}
      {/* Once the slip shows, the account exists and the slip has its own guard. */}
      {slip === null && <UnsavedChangesGuard when={isDirty && !isSubmitting} />}
      <ConfirmDialog
        open={confirmingDeactivation}
        tone="danger"
        title={`Deactivate ${student?.name ?? 'this student'}?`}
        description={DEACTIVATE_DESCRIPTION.student}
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
        {student && <StudentDirectory currentId={student.id} />}
      </div>
    </div>
  );
}
