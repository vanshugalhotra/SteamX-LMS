import { useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { IdCard } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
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
    .min(1, 'Enter a new STEAMX ID')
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
  const formId = useId();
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
      toast.success('STEAMX ID renamed successfully');
      handleClose();
    } catch (error) {
      setFormError({ error });
    }
  });

  return (
    <Modal
      open={open}
      size="sm"
      icon={IdCard}
      title="Rename STEAMX ID"
      description={
        <>
          Change the STEAMX ID for <span className="font-semibold">{user.name}</span> (current ID:{' '}
          <span className="font-mono">{user.steamxId}</span>).
        </>
      }
      locked={busy}
      onClose={handleClose}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            {busy ? 'Renaming…' : 'Rename STEAMX ID'}
          </Button>
        </>
      }
    >
      <Alert variant="warning">This changes the ID they sign in with. Tell them the new ID.</Alert>

      {formError && <ActionError failure={formError} className="mt-4" />}

      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className="mt-4"
      >
        <FormField
          label="New STEAMX ID"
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
      </form>
    </Modal>
  );
}
