import { Badge, StatusBadge } from '@/components/ui/badge';
import { FILE_STATUS_PRESENTATION } from '../config/assets.config';
import type { Asset, AssetFileStatus } from '../model/types';

interface AssetStatusBadgesProps {
  asset: Pick<Asset, 'status' | 'replacement'> & { file: { status: AssetFileStatus } | null };
}

/** File status, plus a badge only for what needs attention: a failed replacement or an archived asset. */
export function AssetStatusBadges({ asset }: AssetStatusBadgesProps) {
  const file = asset.file && FILE_STATUS_PRESENTATION[asset.file.status];
  return (
    <>
      <Badge dot variant={file?.variant ?? 'neutral'}>
        {file?.label ?? 'No file'}
      </Badge>
      {asset.replacement?.status === 'FAILED' && <Badge variant="danger">Replacement failed</Badge>}
      {asset.status === 'ARCHIVED' && <StatusBadge status="Archived" />}
    </>
  );
}
