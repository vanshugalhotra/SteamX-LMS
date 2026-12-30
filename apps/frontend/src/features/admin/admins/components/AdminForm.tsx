import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormSection } from '@/components/form/FormSection';
import type { ActionFailure } from '@/components/ui/error-state';
import { useSession } from '@/features/auth/queries';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { UserLivePreview } from '../../users/components/UserLivePreview';
import { UserFormShell } from '../../users/components/UserFormShell';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import { getUserFieldErrors } from '../../users/model/form-errors';
import type { User } from '../../users/model/types';
import { useCreateAdmin } from '../../users/queries';
import { useSaveUser } from '../../users/use-save-user';
import { getAdminFieldGroups } from '../config/admins.config';
import { createAdminSchema, editAdminSchema, type AdminFormValues } from '../model/schemas';

const toNull = (value: string) => (value === '' ? null : value);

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
  const { saveUser, isSaving } = useSaveUser();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);
  // The backend rejects changing your own status, resetting your own password and deleting yourself.
  const isSelf = admin !== undefined && admin.id === session?.id;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<AdminFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(admin ? editAdminSchema : createAdminSchema),
    defaultValues: toDefaults(admin),
  });

  // Newer server data (refetch, rename) updates only the untouched fields.
  // Not the `resetOptions` option: that would also keep edits through every other reset().
  useEffect(() => {
    if (admin) reset(toDefaults(admin), { keepDirtyValues: true });
  }, [admin, reset]);

  const busy = isSubmitting || create.isPending || isSaving;
  // The page behind an open dialog can't take focus either.
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(
    busy || confirmingDeactivation,
  );
  const values = useWatch({ control, defaultValue: toDefaults(admin) });
  const requiredValues = admin
    ? [values.name ?? '']
    : [
        values.name ?? '',
        values.steamxId ?? '',
        meetsPasswordRules(values.password ?? '') ? 'valid' : '',
      ];
  const filledRequired = requiredValues.filter((value) => value.trim().length > 0).length;

  const showError = (error: unknown) => {
    const fields = Object.keys(toDefaults()) as (keyof AdminFormValues)[];
    const fieldErrors = getUserFieldErrors(error, fields);
    if (fieldErrors.length === 0) {
      // Includes password policy violations, one line per broken rule.
      setFormError({ error });
      return;
    }
    for (const { field, message } of fieldErrors) setError(field, { message });
    focusFirstError();
  };

  const save = async (values: AdminFormValues) => {
    if (busy) return;
    setFormError(null);
    try {
      if (admin) {
        const { statusError } = await saveUser(
          admin,
          { name: values.name, email: toNull(values.email) },
          dirtyFields.status ? values.status : admin.status,
        );
        if (statusError) {
          // Details are already saved; only the status change is still unsaved.
          reset({ ...values, status: admin.status });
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
          steamxId: values.steamxId,
          name: values.name,
          password: values.password,
          email: toNull(values.email),
        });
        createAttempt.renew();
        toast.success('Admin created');
        setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
        return;
      }
      reset(values);
      toast.success('Changes saved');
    } catch (error) {
      if (!admin && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message(
          'Admin was already created. The list has been refreshed. If you did not see the temporary password, reset it from the admin’s edit page.',
        );
        onDone?.();
        return;
      }
      showError(error);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (admin?.status === 'ACTIVE' && values.status === 'INACTIVE') {
      setConfirmingDeactivation(true);
      return;
    }
    await save(values);
  });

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
        onDone: () => {
          setSlip(null);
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
