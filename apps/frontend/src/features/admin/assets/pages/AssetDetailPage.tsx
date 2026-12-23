import { useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { AssetDetailView } from '../components/AssetDetailView';
import { useAsset } from '../queries';

export function AssetDetailPage() {
  const { id = '' } = useParams();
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
  if (error) {
    return (
      <RecordError
        resource="Asset"
        error={error}
        backTo={PATHS.admin.assets}
        backLabel="Back to assets"
        onRetry={() => void refetch()}
      />
    );
  }
  return <AssetDetailView key={asset.id} asset={asset} />;
}
