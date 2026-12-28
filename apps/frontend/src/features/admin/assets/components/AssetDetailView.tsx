import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import {
  useDeleteAssetAction,
  useRenameAsset,
  useToggleAssetStatus,
} from '../hooks/use-asset-actions';
import { useAssetUpload } from '../hooks/use-asset-upload';
import { deleteBlockedReason, isAssetProcessing, replaceBlockedReason } from '../model/asset-rules';
import type { AssetDetail } from '../model/types';
import { ArchiveAssetDialog } from './ArchiveAssetDialog';
import { AssetActions } from './AssetActions';
import { AssetDetailHeader } from './AssetDetailHeader';
import { AssetInfoCards } from './AssetInfoCards';
import { AssetPreview } from './AssetPreview';
import { AssetUsageList } from './AssetUsageList';
import { DeleteAssetDialog } from './DeleteAssetDialog';
import { RenameAssetForm } from './RenameAssetForm';
import { ReplaceAssetFile } from './ReplaceAssetFile';

interface AssetDetailViewProps {
  asset: AssetDetail;
  /** The library, with the search and filters the admin came from. */
  backTo: string;
}

export function AssetDetailView({ asset, backTo }: AssetDetailViewProps) {
  const navigate = useNavigate();
  const { renameAsset, renaming } = useRenameAsset();
  const { toggleStatus, statusPendingId } = useToggleAssetStatus();
  const { removeAsset, deleting } = useDeleteAssetAction();
  // Lives here because rename, replace and delete must not run together.
  const upload = useAssetUpload({ existingAsset: asset });
  const processing = isAssetProcessing(asset);
  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const renameButtonRef = useRef<HTMLButtonElement>(null);
  const closeRename = () => {
    flushSync(() => {
      setRenameOpen(false);
    });
    // The form had the focus and is gone.
    renameButtonRef.current?.focus();
  };

  const onDelete = async () => {
    if (await removeAsset(asset.id)) {
      void navigate(backTo, { replace: true, state: { discardChanges: true } });
    } else {
      setConfirmDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-gray-600 outline-none hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Asset Library
      </Link>

      {renameOpen ? (
        <RenameAssetForm
          initialTitle={asset.title}
          pending={renaming}
          onSubmit={async (title) => {
            const message = await renameAsset(asset.id, title);
            if (!message) closeRename();
            return message;
          }}
          onCancel={closeRename}
        />
      ) : (
        <AssetDetailHeader asset={asset} />
      )}

      <AssetPreview asset={asset} uploading={upload.uploading} />
      <AssetInfoCards asset={asset} />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <AssetUsageList usedIn={asset.usedIn} />
        <section
          className="space-y-3 rounded-3xl bg-gray-50 p-5"
          aria-labelledby="asset-manage-title"
        >
          <h2 id="asset-manage-title" className="text-sm font-semibold">
            Manage this asset
          </h2>
          <AssetActions
            status={asset.status}
            statusPending={statusPendingId === asset.id}
            renameDisabled={upload.uploading}
            deleteBlockedReason={
              upload.uploading
                ? 'Wait for the upload to finish, or cancel it first.'
                : deleteBlockedReason({ usedInTotal: asset.usedIn.total, processing })
            }
            replacementAction={
              <ReplaceAssetFile
                asset={asset}
                upload={upload}
                blockedReason={replaceBlockedReason(processing, asset.type)}
                disabled={renameOpen}
              />
            }
            renameButtonRef={renameButtonRef}
            onRename={() => {
              setRenameOpen(true);
            }}
            onToggleStatus={() => {
              if (asset.status === 'ACTIVE') setConfirmArchive(true);
              else void toggleStatus(asset);
            }}
            onDelete={() => {
              setConfirmDelete(true);
            }}
          />
        </section>
      </div>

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
