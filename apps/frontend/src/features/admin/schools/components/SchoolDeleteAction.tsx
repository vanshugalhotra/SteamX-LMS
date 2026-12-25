/** Deletes a school that was never used. Unlike the purge, it refuses when the school has data. */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ApiError } from '@/lib/api-client';
import type { School } from '../model/types';
import { useDeleteSchool } from '../queries';

/** Names what the API says still uses the school, e.g. "users and deliveries". */
function inUseMessage(error: unknown) {
  const details = error instanceof ApiError ? error.details : undefined;
  const { blockers } = (details ?? {}) as { blockers?: string[] };
  const found = blockers?.length
    ? new Intl.ListFormat('en').format(blockers)
    : 'users, subscriptions or deliveries';
  return `This school has ${found}, so it cannot be deleted here. Set it to inactive instead, or permanently delete all its data from the danger zone.`;
}

interface SchoolDeleteActionProps {
  school: School;
  onDeleted: () => void;
}

export function SchoolDeleteAction({ school, onDeleted }: SchoolDeleteActionProps) {
  const remove = useDeleteSchool();
  const [confirming, setConfirming] = useState(false);

  return (
    <section
      aria-label="Delete unused school"
      className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gray-50 p-4"
    >
      <p className="text-sm text-gray-700">
        Added by mistake? A school with no users, subscriptions or deliveries can be deleted.
      </p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setConfirming(true);
        }}
      >
        Delete unused school
      </Button>
      <DeleteDialog
        open={confirming}
        resource="School"
        name={school.name}
        description="Only a school with no users, subscriptions or deliveries can be deleted. Its class sections are deleted too."
        inUseMessage={inUseMessage}
        onDelete={() => remove.mutateAsync(school.id)}
        onDeleted={onDeleted}
        onClose={() => {
          setConfirming(false);
        }}
      />
    </section>
  );
}
