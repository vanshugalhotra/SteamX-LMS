import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { cardClass } from '@/components/ui/card-styles';
import { cn } from '@/lib/utils';
import { FormActions } from '@/components/form/FormActions';
import { FormRenderer } from '@/components/form/FormRenderer';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useSession } from '@/features/auth/queries';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { meetsPasswordRules } from '@/lib/password-policy';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { CredentialSlipDialog } from '../../users/components/CredentialSlip';
import { RenameSteamxIdDialog } from '../../users/components/RenameSteamxIdDialog';
import { UserLivePreview } from '../../users/components/UserLivePreview';
import { UserStatusSection } from '../../users/components/UserStatusSection';
import type { CredentialSlipData } from '../../users/model/credential-slip';
import type { User } from '../../users/model/types';
import { useCreateAdmin, useUpdateUser, useUpdateUserStatus } from '../../users/queries';
import { getAdminFieldGroups } from '../config/admins.config';
import { createAdminSchema, editAdminSchema, type AdminFormValues } from '../model/schemas';
import { AdminAccountActions } from './AdminAccountActions';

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
  const update = useUpdateUser();
  const updateStatus = useUpdateUserStatus();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);
  // The backend rejects changing your own status, resetting your own password and deleting yourself.
  const isSelf = admin !== undefined && admin.id === session?.id;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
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

  const busy = isSubmitting || create.isPending || update.isPending || updateStatus.isPending;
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
    if (hasErrorCode(error, API_ERROR_CODE.STEAMX_ID_TAKEN)) {
      setError('steamxId', { message: getErrorMessage(error) });
      setFocus('steamxId');
      return;
    }
    if (hasErrorCode(error, API_ERROR_CODE.EMAIL_TAKEN)) {
      setError('email', { message: getErrorMessage(error) });
      setFocus('email');
      return;
    }
    const fieldErrors = getFieldErrors(error);
    const known = Object.keys(fieldErrors).filter((field) => field in toDefaults());
    if (known.length > 0) {
      for (const field of known) {
        setError(field as keyof AdminFormValues, { message: fieldErrors[field] });
      }
      return;
    }
    // Includes password policy violations, one line per broken rule.
    setFormError({ error });
  };

  const save = async (values: AdminFormValues) => {
    if (busy) return;
    setFormError(null);
    try {
      if (admin) {
        await update.mutateAsync({
          id: admin.id,
          body: { name: values.name, email: toNull(values.email) },
        });
        if (dirtyFields.status && values.status !== admin.status) {
          try {
            await updateStatus.mutateAsync({ id: admin.id, status: values.status });
          } catch (error) {
            // Details are already saved; only the status change is still unsaved.
            reset({ ...values, status: admin.status });
            setValue('status', values.status, { shouldDirty: true });
            setFormError({ error, context: 'Details saved, but the status was not changed.' });
            return;
          }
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
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-5">
        <form
          noValidate
          onSubmit={(e) => {
            void onSubmit(e);
          }}
          className={cn(cardClass, 'min-w-0')}
        >
          {formError && <ActionError failure={formError} className="mb-5" />}

          {getAdminFieldGroups(Boolean(admin)).map((group) => (
            <FormSection key={group.id} title={group.title} icon={group.icon}>
              <FormRenderer
                fields={group.fields}
                register={register}
                errors={errors}
                disabled={busy}
                control={control}
              />
              {admin && group.id === 'account' && (
                <>
                  <div className="mb-5">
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
                  {isSelf ? (
                    <p className="text-sm text-neutral-600">
                      This is your own account. Another admin must change its status, reset its
                      password or delete it.
                    </p>
                  ) : (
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
                </>
              )}
            </FormSection>
          ))}

          <FormActions
            busy={busy}
            submitLabel={admin ? 'Save changes' : 'Create admin'}
            onCancel={onCancel}
            showRequiredNote
          />
        </form>
        {admin && !isSelf && <AdminAccountActions admin={admin} />}
      </div>
      {admin && (
        <RenameSteamxIdDialog
          user={admin}
          open={renameDialogOpen}
          onClose={() => {
            setRenameDialogOpen(false);
          }}
        />
      )}
      <CredentialSlipDialog
        data={slip}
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
        title={`Deactivate ${admin?.name ?? 'this admin'}?`}
        description="They will not be able to sign in until you activate the account again. Nothing is deleted."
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
      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        <UserLivePreview
          singular="admin"
          userId={admin?.id}
          name={values.name ?? ''}
          steamxId={(values.steamxId ?? '').toUpperCase()}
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
      </div>
    </div>
  );
}
