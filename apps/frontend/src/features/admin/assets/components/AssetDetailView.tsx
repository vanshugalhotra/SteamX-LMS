import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { cardClass } from '@/components/ui/card-styles';
import { assetPalette } from '../config/asset-palettes';
import {
  useDeleteAssetAction,
  useRenameAsset,
  useToggleAssetStatus,
} from '../hooks/use-asset-actions';
import { useAssetUpload } from '../hooks/use-asset-upload';
import { deleteBlockedReason, isAssetProcessing, replaceBlockedReason } from '../model/asset-rules';
import type { AssetDetail } from '../model/types';
import { ArchiveAssetDialog } from './ArchiveAssetDialog';
import { AssetBanner } from './AssetBanner';
import { AssetFileDetails } from './AssetFileDetails';
import { AssetManageCard } from './AssetManageCard';
import { AssetPreview } from './AssetPreview';
import { AssetUsageList } from './AssetUsageList';
import { DeleteAssetDialog } from './DeleteAssetDialog';
import { RenameAssetDialog } from './RenameAssetDialog';
import { ReplaceAssetFile } from './ReplaceAssetFile';

interface AssetDetailViewProps {
  asset: AssetDetail;
  /** The library, with the search and filters the admin came from. */
  backTo: string;
}

export function AssetDetailView({ asset, backTo }: AssetDetailViewProps) {
  const navigate = useNavigate();
  const { renameAsset, renaming: renamePending } = useRenameAsset();
  const { toggleStatus, statusPendingId } = useToggleAssetStatus();
  const { removeAsset, deleting } = useDeleteAssetAction();
  // Lives here because rename and delete must wait while a new file is being sent.
  const upload = useAssetUpload({ existingAsset: asset });
  const processing = isAssetProcessing(asset);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const onDelete = async () => {
    if (await removeAsset(asset.id)) {
      void navigate(backTo, { replace: true, state: { discardChanges: true } });
    } else {
      setConfirmDelete(false);
    }
  };

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb items={[{ label: 'Asset Library', to: backTo }, { label: asset.title }]} />

      <AssetBanner
        asset={asset}
        renameDisabled={upload.uploading}
        onRename={() => {
          setRenaming(true);
        }}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        {/* The PDF viewer needs all the width it can get. */}
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <section aria-labelledby="asset-preview-title" className={cardClass}>
            <h2 id="asset-preview-title" className="mb-4 text-lg font-semibold">
              Preview
            </h2>
            <AssetPreview asset={asset} uploading={upload.uploading} />
          </section>
          <AssetUsageList usedIn={asset.usedIn} tint={assetPalette(asset).sky} />
        </div>
        <div className="min-w-0 space-y-6">
          <AssetFileDetails asset={asset} />
          <ReplaceAssetFile
            asset={asset}
            upload={upload}
            blockedReason={replaceBlockedReason(processing, asset.type)}
          />
        </div>
      </div>

      <AssetManageCard
        status={asset.status}
        statusPending={statusPendingId === asset.id}
        deleteBlockedReason={
          upload.uploading
            ? 'Wait for the upload to finish, or cancel it first.'
            : deleteBlockedReason({ usedInTotal: asset.usedIn.total, processing })
        }
        onToggleStatus={() => {
          if (asset.status === 'ACTIVE') setConfirmArchive(true);
          else void toggleStatus(asset);
        }}
        onDelete={() => {
          setConfirmDelete(true);
        }}
      />

      {renaming && (
        <RenameAssetDialog
          initialTitle={asset.title}
          pending={renamePending}
          onSubmit={(title) => renameAsset(asset.id, title)}
          onClose={() => {
            setRenaming(false);
          }}
        />
      )}
      <ArchiveAssetDialog
        asset={confirmArchive ? asset : null}
        onConfirm={() => {
          setConfirmArchive(false);
          void toggleStatus(asset);
        }}
        onCancel={() => {
          setConfirmArchive(false);
        }}
      />
      <DeleteAssetDialog
        open={confirmDelete}
        title={asset.title}
        pending={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => {
          setConfirmDelete(false);
        }}
      />
    </div>
  );
}
