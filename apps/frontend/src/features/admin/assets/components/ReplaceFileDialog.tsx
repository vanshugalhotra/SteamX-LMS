import { useEffect, useRef } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { plural } from '@/lib/plural';
import type { AssetDetail } from '../model/types';

function describeReplacement(usedIn: number): string {
  const keepCopy = "The old file can't be restored, so keep your own copy.";
  if (usedIn === 0) return keepCopy;
  const impact = `Used in ${plural(usedIn, 'lesson')}. Students see the new file as soon as it is ready. ${keepCopy}`;
  return usedIn === 1
    ? impact
    : `${impact} Need it in one lesson only? Upload it as a new asset instead.`;
}

function LocalImage({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <img
      ref={image}
      alt={`New file: ${file.name}`}
      className="mx-auto max-h-48 max-w-full rounded-2xl object-contain"
    />
  );
}

interface ReplaceFileDialogProps {
  open: boolean;
  asset: Pick<AssetDetail, 'title' | 'type' | 'usedIn'>;
  file: File;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asked only when a live file would be lost. */
export function ReplaceFileDialog({
  open,
  asset,
  file,
  onConfirm,
  onCancel,
}: ReplaceFileDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={`Replace the file of “${asset.title}”?`}
      description={describeReplacement(asset.usedIn.total)}
      confirmLabel="Replace file"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {open && asset.type === 'IMAGE' && <LocalImage file={file} />}
    </ConfirmDialog>
  );
}
