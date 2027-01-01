/** Saving for the admin, teacher and student forms. What each role sends stays in its own form. */
import { setServerErrors } from '@/lib/server-errors';
import { useState } from 'react';
import type { FieldValues, Path, PathValue, UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import type { ActionFailure } from '@/components/ui/error-state';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import type { CredentialSlipData } from './model/credential-slip';
import type { UpdateUserPayload, User, UserStatus } from './model/types';
import { useSaveUser } from './use-save-user';

/** Codes about one field. Not every role's form has each of these fields. */
const CODE_FIELDS = {
  SCHOOL_REQUIRED: 'schoolId',
  SCHOOL_INACTIVE: 'schoolId',
  STEAMX_ID_TAKEN: 'steamxId',
  EMAIL_TAKEN: 'email',
};

interface UserFormSaveOptions<V extends FieldValues> {
  /** Present when editing. */
  user?: User;
  form: Pick<UseFormReturn<V>, 'handleSubmit' | 'reset' | 'setError' | 'setValue' | 'formState'>;
  /** Fields that can show an error from the API. Other errors go above the form. */
  fields: Path<V>[];
  statusChanged: boolean;
  isCreating: boolean;
  toUpdate: (values: V) => UpdateUserPayload;
  /** `id` stays the same when a create is retried, so a retry can't add a second user. */
  create: (values: V, id: string) => Promise<User>;
  /** Runs before the password slip shows. */
  onCreated: (user: User) => void | Promise<void>;
  /** An earlier attempt already created the user, so its password can't be shown again. */
  onDuplicate: () => void;
}

export function useUserFormSave<V extends FieldValues & { status: UserStatus; password: string }>({
  user,
  form,
  fields,
  statusChanged,
  isCreating,
  toUpdate,
  create,
  onCreated,
  onDuplicate,
}: UserFormSaveOptions<V>) {
  const { handleSubmit, reset, setError, setValue, formState } = form;
  const { saveUser, isSaving } = useSaveUser();
  const createAttempt = useCreateAttemptId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  // Set after create; the page closes only once the slip is dismissed.
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);

  const busy = formState.isSubmitting || isCreating || isSaving;
  // The page behind an open dialog can't take focus either.
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(
    busy || confirmingDeactivation,
  );

  const showError = (error: unknown) => {
    if (setServerErrors(error, setError, fields, CODE_FIELDS)) {
      focusFirstError();
    } else {
      // Includes password policy violations, one line per broken rule.
      setFormError({ error });
    }
  };

  const saveExisting = async (existing: User, values: V) => {
    const { statusError } = await saveUser(
      existing,
      toUpdate(values),
      statusChanged ? values.status : existing.status,
    );
    if (statusError) {
      // Details are already saved; only the status change is still unsaved.
      reset({ ...values, status: existing.status });
      setValue('status' as Path<V>, values.status as PathValue<V, Path<V>>, { shouldDirty: true });
      setFormError({
        error: statusError,
        context: 'Details saved, but the status was not changed.',
      });
      return;
    }
    reset(values);
    toast.success('Changes saved');
  };

  const saveNew = async (values: V) => {
    const created = await create(values, createAttempt.id);
    createAttempt.renew();
    await onCreated(created);
    setSlip({ name: created.name, steamxId: created.steamxId, password: values.password });
  };

  const save = async (values: V) => {
    if (busy) return;
    setFormError(null);
    try {
      if (user) await saveExisting(user, values);
      else await saveNew(values);
    } catch (error) {
      if (!user && hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        onDuplicate();
        return;
      }
      showError(error);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (user?.status === 'ACTIVE' && values.status === 'INACTIVE') {
      setConfirmingDeactivation(true);
      return;
    }
    await save(values);
  });

  return {
    busy,
    formRef,
    formError,
    onSubmit,
    slip,
    closeSlip: () => {
      setSlip(null);
    },
    /** Asks before a save that deactivates the user. */
    deactivation: {
      open: confirmingDeactivation,
      onConfirm: () => {
        void handleSubmit(save)().finally(() => {
          setConfirmingDeactivation(false);
        });
      },
      onCancel: () => {
        setConfirmingDeactivation(false);
      },
    },
  };
}
