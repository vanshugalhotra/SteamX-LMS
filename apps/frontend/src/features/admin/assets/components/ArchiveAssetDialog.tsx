import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { plural } from '@/lib/plural';
import type { Asset } from '../model/types';
import { useAsset } from '../queries';

interface ArchiveAssetDialogProps {
  /** The asset waiting for confirmation, or null when closed. */
  asset: Pick<Asset, 'id' | 'title'> | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** `usedIn` is undefined until the count loads, or when it could not be loaded. */
function describeImpact(usedIn: number | undefined): string {
  if (usedIn === undefined) return 'Lessons that already use it keep working.';
  if (usedIn === 0) return 'No lesson uses it.';
  return `Used in ${plural(usedIn, 'lesson')}. It stays visible there.`;
}

export function ArchiveAssetDialog({ asset, onConfirm, onCancel }: ArchiveAssetDialogProps) {
  const detail = useAsset(asset?.id ?? '');
  return (
    <ConfirmDialog
      open={asset !== null}
      tone="danger"
      title={`Archive “${asset?.title ?? ''}”?`}
      description={`It can no longer be added to new lessons. ${describeImpact(detail.data?.usedIn.total)} You can unarchive it at any time.`}
      confirmLabel="Archive asset"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
