import { formatFileSize } from '@/lib/file-size';
import { MousePointerClick } from 'lucide-react';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { AssetCover } from '@/features/admin/assets/components/AssetCover';
import {
  formatAssetDate,
  getAssetPresentation,
} from '@/features/admin/assets/config/assets.config';
import { useAsset, useAssetAccess } from '@/features/admin/assets/queries';
import type { Asset } from '@/features/admin/assets/model/types';
import { getLoadError } from '@/lib/api-errors';
import { plural } from '@/lib/plural';

/** Side panel of the asset picker while no file is selected. Needs no space on small screens. */
export function NoAssetSelected() {
  return (
    <div className="grid h-full place-content-center justify-items-center border-l border-border bg-neutral-50 p-6 text-center max-lg:hidden">
      <MousePointerClick
        className="size-6 text-neutral-500"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <p className="mt-3 text-sm font-medium text-neutral-900">Select a file to see it here</p>
      <p className="mt-1 text-sm text-neutral-600">Double-click a file to use it right away.</p>
    </div>
  );
}

/** Preview and details of the selected file. The list shows no real previews: each costs a request. */
export function SelectedAssetDetails({ asset }: { asset: Asset }) {
  const { file } = asset;
  const detail = useAsset(asset.id);
  const access = useAssetAccess(asset.type === 'IMAGE' ? asset.id : '', file?.id);
  const usage = detail.data?.usedIn.total;
  const usageError = getLoadError(detail);

  return (
    <section
      aria-label="Selected file"
      className="flex min-h-0 gap-4 border-border bg-neutral-50 p-3 max-lg:border-t lg:flex-col lg:overflow-y-auto lg:border-l lg:p-4"
    >
      <div className="w-28 shrink-0 overflow-hidden rounded-lg border border-border bg-white lg:w-full">
        {access.data ? (
          <img
            src={access.data.url}
            alt={asset.title}
            className="h-20 w-full object-contain lg:h-48"
          />
        ) : access.isLoading ? (
          <Skeleton className="h-20 rounded-none lg:h-48" />
        ) : (
          <AssetCover asset={asset} className="h-20 lg:h-48" />
        )}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <h3 className="line-clamp-3 text-base leading-snug font-semibold wrap-anywhere">
          {asset.title}
        </h3>
        {usageError ? (
          <ErrorState
            className="mt-2"
            context="We couldn't check where it is used."
            error={usageError}
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <p className="mt-1 text-neutral-600">
            {usage === undefined
              ? 'Checking where it is used…'
              : usage === 0
                ? 'Not used in any lesson yet'
                : `Used in ${plural(usage, 'lesson')}`}
          </p>
        )}
        <dl className="mt-4 space-y-2 border-t border-border pt-4 max-lg:hidden">
          <Detail label="File">{file?.originalFilename ?? 'No file name'}</Detail>
          <Detail label="Format">{getAssetPresentation(asset.type, file?.mimeType).label}</Detail>
          <Detail label="Size">{formatFileSize(file?.sizeBytes ?? null)}</Detail>
          {asset.createdAt && <Detail label="Added">{formatAssetDate(asset.createdAt)}</Detail>}
        </dl>
      </div>
    </section>
  );
}

function Detail({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-14 shrink-0 text-neutral-600">{label}</dt>
      <dd className="min-w-0 font-medium wrap-anywhere text-neutral-900">{children}</dd>
    </div>
  );
}
