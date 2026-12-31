import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { AsyncOption } from '@/components/ui/async-select';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormSection } from '@/components/form/FormSection';
import { toNull } from '@/lib/form-values';
import { meetsPasswordRules } from '@/lib/password-policy';
import type { User } from '../../users/model/types';
import { useCreateTeacher } from '../../users/queries';
import { useUserFormSave } from '../../users/use-user-form-save';
import { SameNameWarning } from '../../users/components/SameNameWarning';
import { UserFormShell } from '../../users/components/UserFormShell';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import { TeacherDeliveriesPanel } from './TeacherDeliveriesPanel';
import { TeacherLivePreview } from './TeacherLivePreview';
import { getTeacherFieldGroups } from '../config/teachers.config';
import { createTeacherSchema, editTeacherSchema, type TeacherFormValues } from '../model/schemas';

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
  const [selectedSchool, setSelectedSchool] = useState(presetSchool);
  // The name as it was when the admin left the field; a duplicate check runs on it.
  const [checkedName, setCheckedName] = useState('');

  const form = useForm<TeacherFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(teacher ? editTeacherSchema : createTeacherSchema),
    defaultValues: toDefaults(teacher, schoolName, presetSchool?.id),
  });
  const {
    register,
    control,
    reset,
    getValues,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = form;

  // Newer server data (refetch, rename, late school name) updates only the untouched fields.
  // Not the `resetOptions` option: that would also keep edits through every other reset().
  useEffect(() => {
    if (teacher) reset(toDefaults(teacher, schoolName), { keepDirtyValues: true });
  }, [teacher, schoolName, reset]);

  const { busy, formRef, formError, onSubmit, slip, closeSlip, deactivation } = useUserFormSave({
    user: teacher,
    form,
    fields: Object.keys(toDefaults()) as (keyof TeacherFormValues)[],
    statusChanged: Boolean(dirtyFields.status),
    isCreating: create.isPending,
    toUpdate: (values) => ({
      name: values.name,
      email: toNull(values.email),
      primaryAssignment: toNull(values.primaryAssignment),
    }),
    create: (values, id) =>
      create.mutateAsync({
        id,
        name: values.name,
        password: values.password,
        email: toNull(values.email),
        primaryAssignment: toNull(values.primaryAssignment),
        schoolId: values.schoolId,
      }),
    onCreated: () => {
      toast.success('Teacher created');
      // The new account would match its own name.
      setCheckedName('');
    },
    onDuplicate: () => {
      toast.message(
        'Teacher was already created. The list has been refreshed. If you did not see the temporary password, reset the teacher’s password from the teachers list.',
      );
      onDone?.();
    },
  });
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
      deactivation={deactivation}
      slip={{
        data: slip,
        onAddAnother: () => {
          closeSlip();
          reset({
            ...toDefaults(),
            schoolId: getValues('schoolId'),
          });
        },
        onDone: () => {
          closeSlip();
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
              <SameNameWarning role="teacher" schoolId={values.schoolId ?? ''} name={checkedName} />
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
