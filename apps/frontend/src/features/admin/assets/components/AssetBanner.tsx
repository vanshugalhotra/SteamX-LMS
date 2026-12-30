import { BookOpen, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { assetPalette } from '../config/asset-palettes';
import type { AssetDetail } from '../model/types';
import { AssetCover } from './AssetCover';
import { AssetStatusBadges } from './AssetStatusBadges';

interface AssetBannerProps {
  asset: AssetDetail;
  renameDisabled: boolean;
  onRename: () => void;
}

/** The cover of the asset's card, so the page is recognisable as the asset that was clicked. */
export function AssetBanner({ asset, renameDisabled, onRename }: AssetBannerProps) {
  const { total } = asset.usedIn;

  return (
    <header className="relative isolate overflow-hidden rounded-lg border border-border text-neutral-900">
      {/* Turned grey the same way as the cover, so the two always match. */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0 -z-20',
          assetPalette(asset).sky,
          asset.status === 'ARCHIVED' && 'grayscale',
        )}
      />
      <div className="p-5 sm:p-6 xl:min-h-52 xl:max-w-3/5 xl:p-8">
        <div className="flex flex-wrap gap-1.5">
          <AssetStatusBadges asset={asset} />
        </div>
        <h1 className="mt-3 wrap-anywhere text-xl font-semibold sm:text-2xl">{asset.title}</h1>
        <p className="mt-2 flex items-center gap-2 text-sm">
          <BookOpen className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {total > 0 ? `Used in ${plural(total, 'lesson')}` : 'Not used in any lesson yet'}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-6 rounded-full"
          disabled={renameDisabled}
          onClick={onRename}
        >
          <Pencil aria-hidden="true" />
          Rename
        </Button>
      </div>
      {/* Below the text until there is room for both side by side. */}
      <AssetCover
        asset={asset}
        scene="banner"
        className="h-32 xl:absolute xl:inset-x-0 xl:bottom-0 xl:-z-10 xl:h-48"
      />
    </header>
  );
}
