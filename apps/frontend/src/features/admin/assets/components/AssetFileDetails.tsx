import { formatFileSize } from '@/lib/file-size';
import { CalendarDays, HardDrive, Tag, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cardClass } from '@/components/ui/card-styles';
import { cn } from '@/lib/utils';
import { assetPalette } from '../config/asset-palettes';
import { formatAssetDate, getAssetPresentation } from '../config/assets.config';
import type { AssetDetail } from '../model/types';

export function AssetFileDetails({ asset }: { asset: AssetDetail }) {
  const { file } = asset;
  const { icon, label: format } = getAssetPresentation(asset.type, file?.mimeType);
  const tint = assetPalette(asset).sky;

  return (
    <section aria-labelledby="asset-file-title" className={cardClass}>
      <h2 id="asset-file-title" className="text-lg font-semibold">
        File details
      </h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <Detail icon={Tag} tint={tint} label="File name">
          {file?.originalFilename ?? 'No file'}
        </Detail>
        <Detail icon={icon} tint={tint} label="Format">
          {format}
        </Detail>
        <Detail icon={HardDrive} tint={tint} label="Size">
          {formatFileSize(file?.sizeBytes ?? null)}
        </Detail>
        <Detail icon={CalendarDays} tint={tint} label="Uploaded">
          {formatAssetDate(file?.createdAt ?? asset.createdAt)}
        </Detail>
      </dl>
    </section>
  );
}

function Detail({
  icon: Icon,
  tint,
  label,
  children,
}: {
  icon: LucideIcon;
  tint: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        aria-hidden="true"
        className={cn('grid size-10 shrink-0 place-items-center rounded-lg text-neutral-900', tint)}
      >
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 text-sm">
        <dt className="text-xs text-neutral-500">{label}</dt>
        <dd className="mt-0.5 wrap-anywhere font-medium text-neutral-900">{children}</dd>
      </div>
    </div>
  );
}
