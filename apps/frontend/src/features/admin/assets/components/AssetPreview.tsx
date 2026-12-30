import { lazy, Suspense, useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-errors';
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

  if (!ready) {
    const failed = !uploading && asset.file?.status === 'FAILED';
    return (
      <EmptyState
        compact
        className="min-h-56 justify-center rounded-lg bg-neutral-50"
        icon={failed ? CircleAlert : getAssetPresentation(asset.type, asset.file?.mimeType).icon}
        iconClass={failed ? 'bg-danger-tint text-danger-ink' : undefined}
        title={uploading ? 'Upload in progress' : failed ? 'This file failed' : 'No preview yet'}
        description={uploading ? undefined : previewUnavailableMessage(asset.file, asset.type)}
      />
    );
  }

  if (asset.type === 'PDF') {
    return (
      <Suspense
        fallback={
          <div
            className="grid min-h-64 place-items-center rounded-lg bg-neutral-50"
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
      <Suspense fallback={<PreviewSkeleton />}>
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
      <div className="space-y-3">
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
    return <PreviewSkeleton />;
  }

  return (
    <div className="overflow-hidden rounded-lg bg-neutral-100 p-3">
      <img
        key={url}
        src={url}
        alt={asset.title}
        onError={() => {
          setFailedUrl(url);
        }}
        className="mx-auto max-h-112 w-auto max-w-full rounded-sm object-contain"
      />
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <div role="status" aria-label="Loading preview">
      <Skeleton className="h-56" />
    </div>
  );
}
