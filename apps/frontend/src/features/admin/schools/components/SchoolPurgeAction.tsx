import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ERROR_TOAST_DURATION_MS } from '@/lib/toast-error';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { getErrorKind, isStatus404 } from '@/lib/api-errors';
import { ApiError } from '@/lib/api-client';
import { useQueryClient } from '@tanstack/react-query';
import type { School } from '../model/types';
import { schoolKeys, usePurgeSchool } from '../queries';

/** No answer arrived in time, so the server may still be purging. */
const TIMEOUT_STATUSES = [0, 408, 504];

interface SchoolPurgeActionProps {
  school: School;
  onPurged: () => void;
}

export function SchoolPurgeAction({ school, onPurged }: SchoolPurgeActionProps) {
  const queryClient = useQueryClient();
  const purge = usePurgeSchool();
  const submitting = useRef(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmSchoolCode, setConfirmSchoolCode] = useState('');
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const isInactive = school.status === 'INACTIVE';

  const closeDialog = () => {
    if (purge.isPending) return;
    setDialogOpen(false);
    setConfirmSchoolCode('');
    setFailure(null);
  };

  const handleConfirm = async () => {
    if (submitting.current || purge.isPending || confirmSchoolCode !== school.code) return;
    submitting.current = true;
    setFailure(null);

    try {
      const deleted = await purge.mutateAsync({ id: school.id, confirmSchoolCode });
      const totalRows = Object.values(deleted).reduce((total, count) => total + count, 0);
      setDialogOpen(false);
      toast.success(`School data permanently deleted. ${totalRows.toLocaleString()} rows deleted.`);
      onPurged();
    } catch (error) {
      if (isStatus404(error)) {
        setDialogOpen(false);
        await queryClient.invalidateQueries({ queryKey: schoolKeys.lists() });
        toast.error('School no longer exists', { duration: ERROR_TOAST_DURATION_MS });
        onPurged();
        return;
      }
      const timedOut = error instanceof ApiError && TIMEOUT_STATUSES.includes(error.status);
      // Either way the page may be showing an outdated school.
      if (timedOut || getErrorKind(error) === 'conflict') {
        void queryClient.invalidateQueries({ queryKey: schoolKeys.all });
      }
      setFailure(
        timedOut
          ? 'The purge may still be running. Check whether the school is still listed before you try again.'
          : { error },
      );
    } finally {
      submitting.current = false;
    }
  };

  return (
    <>
      <section
        aria-labelledby="school-danger-zone-title"
        className="mt-8 rounded-2xl border border-danger-line bg-danger-soft/30 p-5 lg:p-6"
      >
        <h2 id="school-danger-zone-title" className="text-lg font-semibold text-danger">
          Danger zone
        </h2>
        <p className="mt-1 text-sm text-gray-700">
          Permanently delete all operational data belonging to this school.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-danger-line pt-4">
          <p className="text-sm text-gray-700">
            {isInactive ? 'This action cannot be undone.' : 'Deactivate the school first'}
          </p>
          <Button
            type="button"
            variant="dangerOutline"
            disabled={!isInactive}
            onClick={() => {
              setConfirmSchoolCode('');
              setFailure(null);
              setDialogOpen(true);
            }}
          >
            Permanently delete school data
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={dialogOpen}
        tone="danger"
        title={`Permanently delete all data of ${school.name}?`}
        description="Review what will be removed before continuing."
        confirmLabel="Permanently delete data"
        confirmDisabled={confirmSchoolCode !== school.code}
        pending={purge.isPending}
        pendingLabel="Deleting school data…"
        onConfirm={() => {
          void handleConfirm();
        }}
        onCancel={closeDialog}
      >
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-gray-700">
          <li>
            All users, deliveries, enrollments, assignments, submissions, and uploaded submission
            files for this school will be deleted.
          </li>
          <li>Course content and the asset library are not affected.</li>
          <li>The school must have no current or future subscription.</li>
          <li>
            This can take up to 10 minutes. If you see an error, check whether the school is still
            listed before you try again.
          </li>
          <li className="font-semibold text-danger">This cannot be undone.</li>
        </ul>
        <div className="mt-4">
          <FormField label={`Type ${school.code} to confirm`}>
            {({ id }) => (
              <Input
                id={id}
                value={confirmSchoolCode}
                disabled={purge.isPending}
                autoComplete="off"
                spellCheck={false}
                placeholder="School code"
                onChange={(event) => {
                  setConfirmSchoolCode(event.currentTarget.value);
                }}
              />
            )}
          </FormField>
        </div>
        {failure && <ActionError failure={failure} className="mt-4" />}
      </ConfirmDialog>
    </>
  );
}
