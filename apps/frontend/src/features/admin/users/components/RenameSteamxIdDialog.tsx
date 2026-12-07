import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { API_ERROR_CODE, getErrorMessages, hasErrorCode } from '@/lib/api-errors';
import { useRenameSteamxId } from '../queries';
import type { User } from '../model/types';

// Mirrors backend isValidSteamxId: ^SCHOOLCODE-[A-Z]{4,8}[0-9]{3}$. The school code is the
// current ID's prefix, since IDs are always SCHOOLCODE-NAMEPART###.
function createRenameSteamxIdSchema(currentSteamxId: string) {
  const schoolCode = currentSteamxId.slice(0, currentSteamxId.lastIndexOf('-'));
  const escapedSchoolCode = schoolCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedSchoolCode}-[A-Z]{4,8}[0-9]{3}$`);
  return z.object({
    steamxId: z
      .string()
      .min(1, 'Enter a new SteamX ID')
      .refine(
        (id) => pattern.test(id),
        `Use the format ${schoolCode}-NAME123 (4-8 capital letters, then 3 digits)`,
      ),
  });
}

interface RenameSteamxIdValues {
  steamxId: string;
}

interface RenameSteamxIdDialogProps {
  user: User;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function RenameSteamxIdDialog({
  user,
  open,
  onClose,
  onSuccess,
}: RenameSteamxIdDialogProps) {
  const { dialogRef } = useNativeDialog(open);
  const renameMutation = useRenameSteamxId();
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RenameSteamxIdValues>({
    resolver: zodResolver(createRenameSteamxIdSchema(user.steamxId)),
    defaultValues: { steamxId: '' },
  });

  const busy = isSubmitting || renameMutation.isPending;

  const handleClose = () => {
    reset();
    setFormErrors([]);
    onClose();
  };

  const onSubmit = handleSubmit(async ({ steamxId }) => {
    setFormErrors([]);
    try {
      await renameMutation.mutateAsync({
        id: user.id,
        steamxId,
      });
      toast.success('SteamX ID renamed successfully');
      handleClose();
      onSuccess();
    } catch (error) {
      console.error('Rename failed:', error);
      if (hasErrorCode(error, API_ERROR_CODE.STEAMX_ID_NOT_RENAMABLE)) {
        setFormErrors(['Platform staff SteamX IDs cannot be renamed.']);
        return;
      }
      if (hasErrorCode(error, API_ERROR_CODE.STEAMX_ID_TAKEN)) {
        setFormErrors(['This SteamX ID is already in use.']);
        return;
      }
      if (hasErrorCode(error, API_ERROR_CODE.INVALID_STEAMX_ID)) {
        setFormErrors(['This SteamX ID does not match the school format.']);
        return;
      }
      if (hasErrorCode(error, API_ERROR_CODE.USER_NOT_MANAGEABLE)) {
        setFormErrors(["You don't have permission to rename this SteamX ID."]);
        return;
      }
      const messages = getErrorMessages(error);
      setFormErrors(
        messages.length > 0 ? messages : ['Failed to rename SteamX ID. Please try again.'],
      );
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

      {formErrors.length > 0 && (
        <Alert className="mt-4 mb-4">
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

      <div className="mt-4 space-y-4">
        <FormField label="New SteamX ID" error={errors.steamxId?.message}>
          {(control) => (
            <div>
              <input
                {...control}
                {...register('steamxId')}
                type="text"
                placeholder="e.g., GPS-JPR-CHANCHAL078"
                disabled={busy}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
              />
              <p className="mt-1.5 text-xs text-gray-500">
                Format: <span className="font-mono">SCHOOLCODE-NAMEPART###</span>
                <br />
                (4-8 letters, then exactly 3 digits)
              </p>
            </div>
          )}
        </FormField>

        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              void onSubmit();
            }}
          >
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
      </div>
    </dialog>
  );
}
