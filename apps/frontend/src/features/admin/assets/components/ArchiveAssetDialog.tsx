import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface ArchiveAssetDialogProps {
  /** The asset waiting for confirmation, or null when closed. */
  title: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ArchiveAssetDialog({ title, onConfirm, onCancel }: ArchiveAssetDialogProps) {
  return (
    <ConfirmDialog
      open={title !== null}
      tone="danger"
      title={`Archive “${title ?? ''}”?`}
      description="It can no longer be added to new lessons. Lessons that already use it keep working. You can unarchive it at any time."
      confirmLabel="Archive asset"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
