import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useRenameSteamxId } from '../queries';
import { ADMIN_STEAMX_ID_HELP, adminSteamxIdSchema } from '../model/admin-steamx-id';
import type { User } from '../model/types';

const SCHOOL_ID_FORMAT = '4-8 letters, then 3 digits';

// Mirrors backend isValidSteamxId: ^SCHOOLCODE-[A-Z]{4,8}[0-9]{3}$. Only the part after the
// school code is typed; the code itself can't change.
const renameSchoolSteamxIdSchema = z.object({
  steamxId: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Enter a new SteamX ID')
    .regex(/^[A-Z]{4,8}[0-9]{3}$/, `Use ${SCHOOL_ID_FORMAT}`),
});

const renameAdminSteamxIdSchema = z.object({ steamxId: adminSteamxIdSchema });

interface RenameSteamxIdValues {
  steamxId: string;
}

interface RenameSteamxIdDialogProps {
  user: User;
  open: boolean;
  onClose: () => void;
}

export function RenameSteamxIdDialog({ user, open, onClose }: RenameSteamxIdDialogProps) {
  const isAdmin = user.userType === 'PLATFORM_STAFF';
  // Everything up to the last hyphen, e.g. "NORTH-". Admin IDs have no fixed part.
  const prefix = isAdmin ? '' : user.steamxId.slice(0, user.steamxId.lastIndexOf('-') + 1);
  const { dialogRef } = useNativeDialog(open);
  const renameMutation = useRenameSteamxId();
  const [formError, setFormError] = useState<ActionFailure | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RenameSteamxIdValues>({
    resolver: zodResolver(isAdmin ? renameAdminSteamxIdSchema : renameSchoolSteamxIdSchema),
    defaultValues: { steamxId: '' },
  });

  const busy = isSubmitting || renameMutation.isPending;

  const handleClose = () => {
    reset();
    setFormError(null);
    onClose();
  };

  const onSubmit = handleSubmit(async ({ steamxId }) => {
    setFormError(null);
    try {
      await renameMutation.mutateAsync({
        id: user.id,
        steamxId: prefix + steamxId,
      });
      toast.success('SteamX ID renamed successfully');
      handleClose();
    } catch (error) {
      setFormError({ error });
    }
  });

  return (
    <dialog
      ref={dialogRef}
      onClose={handleClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      aria-labelledby="rename-steamx-id-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-foreground shadow-2xl backdrop:bg-ink/40"
    >
      <h2 id="rename-steamx-id-title" className="text-lg font-semibold">
        Rename SteamX ID
      </h2>
      <p className="mt-1.5 text-sm text-gray-600">
        Change the SteamX ID for <span className="font-semibold">{user.name}</span> (current ID:{' '}
        <span className="font-mono">{user.steamxId}</span>).
      </p>

      <Alert variant="warning" className="mt-4">
        This changes the ID they sign in with. Tell them the new ID.
      </Alert>

      {formError && <ActionError failure={formError} className="mt-4 mb-4" />}

      <form
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className="mt-4"
      >
        <FormField
          label="New SteamX ID"
          help={isAdmin ? ADMIN_STEAMX_ID_HELP : `After the school code: ${SCHOOL_ID_FORMAT}.`}
          error={errors.steamxId?.message}
        >
          {(control) => (
            <div className="flex items-center gap-2">
              {prefix && <span className="shrink-0 font-mono text-sm">{prefix}</span>}
              <Input
                {...control}
                {...register('steamxId')}
                placeholder={isAdmin ? 'e.g. ADM-PRIYA' : 'e.g. ADAL042'}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={busy}
                className="font-mono uppercase placeholder:normal-case"
              />
            </div>
          )}
        </FormField>

        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                Renaming…
              </>
            ) : (
              'Rename SteamX ID'
            )}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
