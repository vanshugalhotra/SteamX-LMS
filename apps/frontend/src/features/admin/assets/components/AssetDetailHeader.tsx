import type { AssetDetail } from '../model/types';
import { AssetStatusBadges } from './AssetStatusBadges';

export function AssetDetailHeader({ asset }: { asset: AssetDetail }) {
  return (
    <header className="min-w-0">
      <h1 className="wrap-break-word text-2xl font-semibold">{asset.title}</h1>
      <p className="mt-1 truncate text-xs text-gray-600">
        {asset.file?.originalFilename ?? 'No file'}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <AssetStatusBadges asset={asset} />
      </div>
    </header>
  );
}
