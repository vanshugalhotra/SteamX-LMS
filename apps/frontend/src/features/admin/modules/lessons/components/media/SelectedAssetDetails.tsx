import { useAsset, useAssetAccess } from '@/features/admin/assets/queries';
import type { Asset } from '@/features/admin/assets/model/types';
import { plural } from '@/lib/plural';
import { AssetThumb } from './AssetThumb';
import { describeFile } from './file-display';

/** Details of the one selected asset. The grid shows icons only: a preview costs a request each. */
export function SelectedAssetDetails({ asset }: { asset: Asset }) {
  const detail = useAsset(asset.id);
  const access = useAssetAccess(asset.type === 'IMAGE' ? asset.id : '');
  const usage = detail.data?.usedIn.total;

  return (
    <section
      aria-label="Selected file"
      className="mt-4 flex items-center gap-4 rounded-lg bg-primary-tint/50 p-3"
    >
      {access.data ? (
        <img
          src={access.data.url}
          alt={asset.title}
          className="h-24 w-32 shrink-0 rounded-lg bg-white object-contain"
        />
      ) : (
        <AssetThumb type={asset.type} mimeType={asset.file?.mimeType} className="size-14" />
      )}
      <div className="min-w-0 text-sm">
        <p className="font-semibold break-words">{asset.title}</p>
        <p className="mt-0.5 break-words text-neutral-600">{describeFile(asset.file)}</p>
        {usage !== undefined && (
          <p className="mt-0.5 text-neutral-600">
            {usage === 0 ? 'Not used in any lesson yet' : `Used in ${plural(usage, 'lesson')}`}
          </p>
        )}
      </div>
    </section>
  );
}
