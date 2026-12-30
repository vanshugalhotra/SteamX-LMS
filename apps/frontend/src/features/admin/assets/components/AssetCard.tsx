import { ArrowRight, CircleAlert, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAssetDate } from '../config/assets.config';
import { libraryNote } from '../model/asset-rules';
import type { Asset } from '../model/types';
import { AssetCardContent } from './AssetCardContent';
import { AssetStatusBadges } from './AssetStatusBadges';

/** Content of an asset card. The list makes the whole card a link to the asset. */
export function AssetCard({ asset }: { asset: Asset }) {
  const note = libraryNote(asset);
  const NoteIcon = note?.failed ? CircleAlert : Info;

  return (
    <div className="flex h-full flex-col">
      <AssetCardContent asset={asset} badges={<AssetStatusBadges asset={asset} />}>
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
      </AssetCardContent>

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
