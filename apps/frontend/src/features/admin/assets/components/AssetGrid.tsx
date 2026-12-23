import { useState, type ReactNode } from 'react';
import { ListResults } from '@/components/list/ListResults';
import { ListError } from '@/components/list/ListStates';
import type { PageChangeOptions, Paginated } from '@/lib/pagination';
import type { Asset } from '../model/types';
import { ArchiveAssetDialog } from './ArchiveAssetDialog';
import { AssetCard } from './AssetCard';
import { useToggleAssetStatus } from '../hooks/use-asset-actions';

interface AssetGridProps {
  data: Paginated<Asset> | undefined;
  isPending: boolean;
  isError: boolean;
  isRefreshing: boolean;
  emptyState: ReactNode;
  onRetry: () => void;
  onPageChange: (page: number, options?: PageChangeOptions) => void;
}

function AssetGridSkeleton() {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      role="status"
      aria-label="Loading assets"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="h-64 animate-pulse rounded-3xl bg-gray-100" />
      ))}
    </div>
  );
}

export function AssetGrid({
  data,
  isPending,
  isError,
  isRefreshing,
  emptyState,
  onRetry,
  onPageChange,
}: AssetGridProps) {
  const { toggleStatus, statusPendingId } = useToggleAssetStatus();
  const [archiving, setArchiving] = useState<Asset | null>(null);

  let content: ReactNode;
  if (isPending) content = <AssetGridSkeleton />;
  else if (isError)
    content = (
      <ListError message="We couldn't load the assets. Please try again." onRetry={onRetry} />
    );
  else if (!data?.items.length) content = emptyState;
  else
    content = (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.items.map((asset) => (
          <AssetCard
            key={asset.id}
            asset={asset}
            onToggleStatus={(target) => {
              if (target.status === 'ACTIVE') setArchiving(target);
              else toggleStatus(target);
            }}
            statusPending={statusPendingId === asset.id}
          />
        ))}
      </div>
    );

  return (
    <>
      <ListResults
        label="Assets"
        data={data}
        isRefreshing={isRefreshing}
        onPageChange={onPageChange}
      >
        {content}
      </ListResults>
      <ArchiveAssetDialog
        title={archiving?.title ?? null}
        onConfirm={() => {
          if (archiving) toggleStatus(archiving);
          setArchiving(null);
        }}
        onCancel={() => {
          setArchiving(null);
        }}
      />
    </>
  );
}
