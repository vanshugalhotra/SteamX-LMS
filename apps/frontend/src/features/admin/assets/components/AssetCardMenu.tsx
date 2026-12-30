import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ActionMenu } from '@/components/ui/action-menu';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { useToggleAssetStatus } from '../hooks/use-asset-actions';
import { statusActionLabel } from '../model/asset-rules';
import type { Asset } from '../model/types';
import { ArchiveAssetDialog } from './ArchiveAssetDialog';

/** Actions on an asset card. Delete is only on the asset's page, which shows where it is used. */
export function AssetCardMenu({ asset }: { asset: Asset }) {
  const navigate = useNavigate();
  const returnState = useReturnState();
  const { toggleStatus, statusPendingId } = useToggleAssetStatus();
  const [archiving, setArchiving] = useState(false);
  const active = asset.status === 'ACTIVE';

  return (
    <>
      <ActionMenu
        label={`Actions for ${asset.title}`}
        trigger="floating"
        actions={[
          {
            label: 'Rename or replace file',
            icon: Pencil,
            onSelect: () => {
              void navigate(PATHS.admin.assetView(asset.id), { state: returnState });
            },
          },
          {
            label: statusActionLabel(asset.status),
            icon: active ? Archive : ArchiveRestore,
            danger: active,
            disabled: statusPendingId !== null,
            onSelect: () => {
              if (active) setArchiving(true);
              else void toggleStatus(asset);
            },
          },
        ]}
      />
      <ArchiveAssetDialog
        asset={archiving ? asset : null}
        onConfirm={() => {
          setArchiving(false);
          void toggleStatus(asset);
        }}
        onCancel={() => {
          setArchiving(false);
        }}
      />
    </>
  );
}
