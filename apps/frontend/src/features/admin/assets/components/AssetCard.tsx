import { formatFileSize } from '@/lib/file-size';
import { ArrowRight, CircleAlert, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAssetDate, getAssetPresentation } from '../config/assets.config';
import { libraryNote } from '../model/asset-rules';
import type { Asset } from '../model/types';
import { AssetCover } from './AssetCover';
import { AssetStatusBadges } from './AssetStatusBadges';

/** Content of an asset card. The list makes the whole card a link to the asset. */
export function AssetCard({ asset }: { asset: Asset }) {
  const { icon: TypeIcon, label: format } = getAssetPresentation(asset.type, asset.file?.mimeType);
  const note = libraryNote(asset);
  const NoteIcon = note?.failed ? CircleAlert : Info;

  return (
    <div className="flex h-full flex-col">
      <div className="relative overflow-hidden">
        <AssetCover
          asset={asset}
          className="h-36 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
        />
        {/* The right side stays free for the menu button. */}
        <div className="absolute top-3 right-14 left-3 flex flex-wrap gap-1.5">
          <AssetStatusBadges asset={asset} />
        </div>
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
              {formatFileSize(asset.file.sizeBytes)}
            </span>
          </p>
        )}
        {note && (
          <p
            className={cn(
              'mt-3 flex items-start gap-1.5 text-xs leading-5',
              note.failed ? 'text-danger-ink' : 'text-warning-ink',
            )}
          >
            <NoteIcon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {note.text}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <span className="text-xs whitespace-nowrap text-neutral-500">
          Added{' '}
          <span className="font-medium text-neutral-700">{formatAssetDate(asset.createdAt)}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          View asset
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </span>
      </div>
    </div>
  );
}
