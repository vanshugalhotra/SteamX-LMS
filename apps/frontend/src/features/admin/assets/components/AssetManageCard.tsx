import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { statusActionLabel } from '../model/asset-rules';
import type { AssetStatus } from '../model/types';

interface AssetManageCardProps {
  status: AssetStatus;
  statusPending: boolean;
  deleteBlockedReason: string | null;
  onToggleStatus: () => void;
  onDelete: () => void;
}

/** At the bottom of the page, away from the everyday actions. */
export function AssetManageCard({
  status,
  statusPending,
  deleteBlockedReason,
  onToggleStatus,
  onDelete,
}: AssetManageCardProps) {
  const archived = status === 'ARCHIVED';
  const ToggleIcon = archived ? ArchiveRestore : Archive;

  return (
    <section
      aria-label="Archive or delete"
      className="divide-y divide-border rounded-lg border border-border bg-white px-4 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-sans text-sm font-semibold text-neutral-900">
            {archived ? 'This asset is archived' : 'No longer needed?'}
          </h2>
          <p className="mt-0.5 text-sm text-neutral-600">
            {archived
              ? 'Unarchive it to add it to new lessons again.'
              : 'Archive it to stop it being added to new lessons. Lessons that already use it keep working.'}
          </p>
        </div>
        <Button type="button" variant="secondary" disabled={statusPending} onClick={onToggleStatus}>
          <ToggleIcon aria-hidden="true" />
          {statusActionLabel(status)}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 py-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-sans text-sm font-semibold text-neutral-900">Delete this asset</h2>
          <p id="asset-delete-hint" className="mt-0.5 text-sm text-neutral-600">
            {deleteBlockedReason ?? 'Removes the asset and its file for good.'}
          </p>
        </div>
        <Button
          type="button"
          variant="dangerOutline"
          disabled={deleteBlockedReason !== null}
          aria-describedby="asset-delete-hint"
          onClick={onDelete}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </div>
    </section>
  );
}
