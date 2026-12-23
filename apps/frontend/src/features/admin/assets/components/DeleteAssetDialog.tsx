import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface DeleteAssetDialogProps {
  open: boolean;
  title: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteAssetDialog({
  open,
  title,
  pending,
  onConfirm,
  onCancel,
}: DeleteAssetDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={`Delete “${title}”?`}
      description="The asset and its file will be permanently removed from the library. This cannot be undone."
      confirmLabel="Delete asset"
      pending={pending}
      pendingLabel="Deleting…"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
