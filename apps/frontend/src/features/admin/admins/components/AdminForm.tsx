import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormSection } from '@/components/form/FormSection';
import { useSession } from '@/features/auth/queries';
import { toNull } from '@/lib/form-values';
import { meetsPasswordRules } from '@/lib/password-policy';
import { UserLivePreview } from '../../users/components/UserLivePreview';
import { UserFormShell } from '../../users/components/UserFormShell';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import type { User } from '../../users/model/types';
import { useCreateAdmin } from '../../users/queries';
import { useUserFormSave } from '../../users/use-user-form-save';
import { getAdminFieldGroups } from '../config/admins.config';
import { createAdminSchema, editAdminSchema, type AdminFormValues } from '../model/schemas';

function toDefaults(admin?: User): AdminFormValues {
  return {
    name: admin?.name ?? '',
    email: admin?.email ?? '',
    status: admin?.status ?? 'ACTIVE',
    steamxId: admin?.steamxId ?? '',
    password: '',
  };
}

interface AdminFormProps {
  /** Present when editing. */
  admin?: User;
  /** Called after a create. Saving an edit stays on the page. */
  onDone?: () => void;
  onCancel: () => void;
}

export function AdminForm({ admin, onDone, onCancel }: AdminFormProps) {
  const session = useSession();
  const create = useCreateAdmin();
  // The backend rejects changing your own status, resetting your own password and deleting yourself.
  const isSelf = admin !== undefined && admin.id === session?.id;

  const form = useForm<AdminFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(admin ? editAdminSchema : createAdminSchema),
    defaultValues: toDefaults(admin),
  });
  const {
    register,
    control,
    reset,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = form;

  // Newer server data (refetch, rename) updates only the untouched fields.
  // Not the `resetOptions` option: that would also keep edits through every other reset().
  useEffect(() => {
    if (admin) reset(toDefaults(admin), { keepDirtyValues: true });
  }, [admin, reset]);

  const { busy, formRef, formError, onSubmit, slip, closeSlip, deactivation } = useUserFormSave({
    user: admin,
    form,
    fields: Object.keys(toDefaults()) as (keyof AdminFormValues)[],
    statusChanged: Boolean(dirtyFields.status),
    isCreating: create.isPending,
    toUpdate: (values) => ({ name: values.name, email: toNull(values.email) }),
    create: (values, id) =>
      create.mutateAsync({
        id,
        steamxId: values.steamxId,
        name: values.name,
        password: values.password,
        email: toNull(values.email),
      }),
    onCreated: () => {
      toast.success('Admin created');
    },
    onDuplicate: () => {
      toast.message(
        'Admin was already created. The list has been refreshed. If you did not see the temporary password, reset it from the admin’s edit page.',
      );
      onDone?.();
    },
  });
  const values = useWatch({ control, defaultValue: toDefaults(admin) });
  const requiredValues = admin
    ? [values.name ?? '']
    : [
        values.name ?? '',
        values.steamxId ?? '',
        meetsPasswordRules(values.password ?? '') ? 'valid' : '',
      ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;

  return (
    <UserFormShell
      role="admin"
      user={admin}
      isSelf={isSelf}
      formRef={formRef}
      formError={formError}
      busy={busy}
      hasUnsavedChanges={isDirty && !isSubmitting}
      onSubmit={onSubmit}
      onCancel={onCancel}
      deactivation={deactivation}
      slip={{
        data: slip,
        onDone: () => {
          closeSlip();
          onDone?.();
        },
      }}
      preview={
        <UserLivePreview
          singular="admin"
          userId={admin?.id}
          name={values.name ?? ''}
          steamxId={admin?.steamxId ?? (values.steamxId ?? '').toUpperCase()}
          steamxIdPlaceholder="No SteamX ID yet"
          details={[
            {
              icon: Mail,
              label: 'Email',
              value: values.email ?? '',
              placeholder: 'No email added',
            },
          ]}
          status={admin ? values.status : undefined}
          filledRequired={filledRequired}
          requiredFieldCount={requiredValues.length}
        />
      }
    >
      {getAdminFieldGroups(Boolean(admin))
        .filter((group) => group.fields.length > 0 || !isSelf)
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
              />
            )}
            {admin && group.id === 'account' && (
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <UserStatusSection
                    plural="admins"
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
