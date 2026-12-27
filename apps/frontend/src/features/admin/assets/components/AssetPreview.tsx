import { lazy, Suspense, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { getAssetPresentation } from '../config/assets.config';
import { canPreview, previewUnavailableMessage } from '../model/asset-rules';
import type { AssetDetail } from '../model/types';
import { useAssetAccess } from '../queries';

const LazyProtectedVideoPlayer = lazy(() =>
  import('@/components/lesson-content/ProtectedVideoPlayer').then(({ ProtectedVideoPlayer }) => ({
    default: ProtectedVideoPlayer,
  })),
);

const LazyProtectedPdfViewer = lazy(() =>
  import('@/components/lesson-content/ProtectedPdfViewer').then(({ ProtectedPdfViewer }) => ({
    default: ProtectedPdfViewer,
  })),
);

type PreviewAsset = Pick<AssetDetail, 'id' | 'type' | 'title' | 'file'>;

export function AssetPreview({ asset, uploading }: { asset: PreviewAsset; uploading: boolean }) {
  const ready = canPreview(asset.file?.status, asset.type);
  const access = useAssetAccess(ready && asset.type === 'IMAGE' ? asset.id : '', asset.file?.id);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { refetch } = access;
  const expiresAt = access.data?.expiresAt;

  // The URL is short-lived: fetch a fresh one shortly before it expires.
  useEffect(() => {
    if (!expiresAt) return;
    const delay = Math.max(Date.parse(expiresAt) - Date.now() - 30_000, 5_000);
    const timer = window.setTimeout(() => void refetch(), delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [expiresAt, refetch]);

  const presentation = getAssetPresentation(asset.type, asset.file?.mimeType);
  const Icon = presentation.icon;

  if (!ready) {
    return (
      <div
        className={cn('grid min-h-56 place-items-center rounded-3xl p-6', presentation.className)}
      >
        <div className="text-center">
          <Icon className="mx-auto size-10" aria-hidden="true" />
          <p className="mt-2 text-xs font-semibold">
            {uploading ? 'Upload in progress.' : previewUnavailableMessage(asset.file, asset.type)}
          </p>
        </div>
      </div>
    );
  }

  if (asset.type === 'PDF') {
    return (
      <Suspense
        fallback={
          <div
            className="grid min-h-64 place-items-center rounded-2xl bg-brand-side"
            role="status"
            aria-label="Loading protected PDF viewer"
          />
        }
      >
        <LazyProtectedPdfViewer
          // The viewer loads once per asset, so a replaced file needs a new one.
          key={asset.file?.id}
          reference={{ kind: 'asset', assetId: asset.id }}
          title={asset.title}
        />
      </Suspense>
    );
  }

  if (asset.type === 'VIDEO') {
    return (
      <Suspense
        fallback={
          <div
            className="h-56 animate-pulse rounded-3xl bg-gray-100"
            role="status"
            aria-label="Loading preview"
          />
        }
      >
        <LazyProtectedVideoPlayer
          // The player asks for access once per file, so a replaced file needs a new one.
          key={asset.file?.id}
          reference={{ kind: 'asset', assetId: asset.id }}
          title={asset.title}
        />
      </Suspense>
    );
  }

  const url = access.data?.url;
  const mediaFailed = url !== undefined && failedUrl === url;

  // A failed renewal keeps the preview: the link on screen still works.
  if ((access.isError && !access.data) || mediaFailed) {
    return (
      <div className="space-y-3 rounded-3xl bg-gray-50 p-5">
        <Alert>
          {access.isError ? getErrorMessage(access.error) : "The preview couldn't be loaded."}
        </Alert>
        <Button variant="secondary" disabled={access.isFetching} onClick={() => void refetch()}>
          Reload preview
        </Button>
      </div>
    );
  }

  if (url === undefined) {
    return (
      <div
        className="h-56 animate-pulse rounded-3xl bg-gray-100"
        role="status"
        aria-label="Loading preview"
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-gray-50 p-3">
      <img
        key={url}
        src={url}
        alt={asset.title}
        onError={() => {
          setFailedUrl(url);
        }}
        className="mx-auto max-h-96 w-auto max-w-full rounded-2xl object-contain"
      />
    </div>
  );
}
