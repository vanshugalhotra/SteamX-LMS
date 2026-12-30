import type { ReactNode } from 'react';
import { formatAssetSize, getAssetPresentation } from '../config/assets.config';
import type { Asset, AssetFileSummary } from '../model/types';
import { AssetCover } from './AssetCover';

interface AssetCardContentProps {
  asset: Pick<Asset, 'id' | 'type' | 'title' | 'status'> & {
    file: Pick<AssetFileSummary, 'originalFilename' | 'mimeType' | 'sizeBytes'> | null;
  };
  badges: ReactNode;
  /** Shown under the file, e.g. what needs attention. */
  children?: ReactNode;
}

/** Cover and details of an asset card. The upload form shows the same thing as its preview. */
export function AssetCardContent({ asset, badges, children }: AssetCardContentProps) {
  const { icon: TypeIcon, label: format } = getAssetPresentation(asset.type, asset.file?.mimeType);

  return (
    <>
      <div className="relative overflow-hidden">
        <AssetCover
          asset={asset}
          className="h-36 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
        />
        {/* The right side stays free for the menu button. */}
        <div className="absolute top-3 right-14 left-3 flex flex-wrap gap-1.5">{badges}</div>
      </div>

      <div className="flex-1 px-5 pt-4 pb-5">
        <h2 className="line-clamp-2 wrap-anywhere text-base leading-snug font-semibold">
          {asset.title}
        </h2>
        {asset.file?.originalFilename && (
          <p className="mt-1 truncate text-xs text-neutral-500">{asset.file.originalFilename}</p>
        )}
        {asset.file && (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-neutral-600">
            <TypeIcon
              className="size-4 shrink-0 text-neutral-500"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>
              <span className="font-semibold text-neutral-900">{format}</span>
              {' · '}
              {formatAssetSize(asset.file.sizeBytes)}
            </span>
          </p>
        )}
        {children}
      </div>
    </>
  );
}
