import { useLocation, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { AssetDetailView } from '../components/AssetDetailView';
import { useAsset } from '../queries';

export function AssetDetailPage() {
  const { id = '' } = useParams();
  const backTo = getReturnPath(useLocation().state) ?? PATHS.admin.assets;
  const { data: asset, isPending, error, refetch } = useAsset(id);

  if (isPending) {
    return (
      <div
        className="h-64 animate-pulse rounded-3xl bg-gray-100"
        role="status"
        aria-label="Loading asset"
      />
    );
  }
  // A failed background refresh keeps the page: replacing it would stop a running upload.
  if (!asset) {
    return (
      <RecordError
        resource="Asset"
        error={error}
        backTo={backTo}
        backLabel="Back to assets"
        onRetry={() => void refetch()}
      />
    );
  }
  return <AssetDetailView key={asset.id} asset={asset} backTo={backTo} />;
}
