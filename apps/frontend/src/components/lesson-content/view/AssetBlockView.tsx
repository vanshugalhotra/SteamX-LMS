import { lazy, Suspense, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { getErrorMessage, isRetryable } from '@/lib/api-errors';
import { MEDIA_SIZES, PDF_DISPLAYS } from '../content-options';
import { LessonIcon } from '../lesson-icons';
import { LessonImage } from '../LessonMedia';
import { MEDIA_SIZE_WIDTH } from '../media';
import { getReferenceKey, type ProtectedMediaReference } from '../protected-access';
import {
  getOption,
  getString,
  type LessonAsset,
  type LessonBlock,
  type LessonReference,
  type UseAssetUrl,
} from './lesson-block';

const LazyProtectedPdfViewer = lazy(() =>
  import('../ProtectedPdfViewer').then(({ ProtectedPdfViewer }) => ({
    default: ProtectedPdfViewer,
  })),
);

const LazyProtectedVideoPlayer = lazy(() =>
  import('../ProtectedVideoPlayer').then(({ ProtectedVideoPlayer }) => ({
    default: ProtectedVideoPlayer,
  })),
);

/** Compact PDF: a file card; the viewer loads only when the student opens it. */
function PdfCard({ title, children }: { title: string; children: ReactNode }) {
  const viewerId = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="lx-pdf">
        <span className="lx-pdf-pg" aria-hidden="true">
          PDF
        </span>
        <p>
          <b>{title}</b>
          <span>PDF document</span>
        </p>
        <button
          type="button"
          className="lx-btn lx-btn-gh"
          aria-expanded={open}
          aria-controls={open ? viewerId : undefined}
          onClick={() => {
            setOpen((value) => !value);
          }}
        >
          <LessonIcon name="eye" />
          {open ? 'Close' : 'Open'}
        </button>
      </div>
      {open && (
        <div id={viewerId} className="lx-pdfv">
          {children}
        </div>
      )}
    </>
  );
}

/** An image, video or PDF block. */
export function AssetBlockView({
  block,
  asset,
  useAssetUrl,
  lessonReference,
}: {
  block: LessonBlock;
  asset: LessonAsset | undefined;
  useAssetUrl: UseAssetUrl;
  lessonReference?: LessonReference;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Signed image links expire; one fresh link is requested before the student sees an error.
  const requestedFreshLink = useRef(false);
  const assetId = block.assetId ?? '';
  const archived = asset?.status === 'ARCHIVED';
  const notReady = asset?.file !== undefined && asset.file?.status !== 'READY';
  const ready = Boolean(assetId) && !archived && !notReady;
  const access = useAssetUrl(block.type === 'IMAGE' && ready ? assetId : '');
  const url = access.data?.url;
  const caption = getString(block.content, 'caption');
  const mediaSize = getOption(MEDIA_SIZES, block.content.size, 'full');
  const PreviewIcon = block.type === 'IMAGE' ? ImageIcon : FileText;
  const figcaption = caption ? <figcaption>{caption}</figcaption> : null;

  if (!assetId) return <p className="text-sm text-neutral-600">No file chosen.</p>;
  if (archived) return <p className="text-sm text-neutral-600">This file has been archived.</p>;
  if (notReady)
    return <p className="text-sm text-neutral-600">This file is not ready to preview.</p>;

  const reference: ProtectedMediaReference = lessonReference
    ? {
        kind: 'lesson',
        deliveryId: lessonReference.deliveryId,
        lessonId: lessonReference.lessonId,
        assetId,
      }
    : { kind: 'asset', assetId };
  const referenceKey = getReferenceKey(reference);

  if (block.type === 'VIDEO') {
    return (
      <figure className="lx-figure">
        <div
          data-media-size={mediaSize}
          className="lx-sized"
          style={{ '--sz': MEDIA_SIZE_WIDTH[mediaSize] } as CSSProperties}
        >
          <Suspense
            fallback={
              <div
                className="protected-video protected-video-loading"
                role="status"
                aria-label="Loading protected video player"
              >
                <Spinner />
              </div>
            }
          >
            <LazyProtectedVideoPlayer
              key={referenceKey}
              reference={reference}
              title={asset?.title ?? 'Lesson video'}
            />
          </Suspense>
        </div>
        {figcaption}
      </figure>
    );
  }

  if (block.type === 'PDF') {
    const title = asset?.title ?? 'Lesson PDF';
    const viewer = (
      <Suspense
        fallback={
          <div
            className="grid min-h-64 place-items-center rounded-lg bg-neutral-50"
            role="status"
            aria-label="Loading protected PDF viewer"
          >
            <Spinner />
          </div>
        }
      >
        <div className="overflow-hidden rounded-xl">
          <LazyProtectedPdfViewer key={referenceKey} reference={reference} title={title} />
        </div>
      </Suspense>
    );
    return (
      <figure className="lx-figure">
        {getOption(PDF_DISPLAYS, block.content.display, 'viewer') === 'card' ? (
          <PdfCard title={title}>{viewer}</PdfCard>
        ) : (
          viewer
        )}
        {figcaption}
      </figure>
    );
  }

  if (access.isError || (url !== undefined && failedUrl === url)) {
    const canRetry = !access.isError || isRetryable(access.error);
    return (
      <div className="space-y-3">
        <Alert>
          {canRetry
            ? "This picture couldn't load. Check your connection and try again."
            : getErrorMessage(access.error)}
        </Alert>
        {canRetry && (
          <Button
            type="button"
            variant="secondary"
            disabled={access.isFetching}
            onClick={() => {
              setFailedUrl(null);
              void access.refetch();
            }}
          >
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (url === undefined) {
    return (
      <div
        className="grid min-h-48 place-items-center rounded-lg bg-neutral-50"
        role="status"
        aria-live="polite"
        aria-label="Loading lesson file"
      >
        <div className="flex flex-col items-center gap-3">
          <span className="grid size-14 place-items-center rounded-lg bg-primary-tint text-primary-dark">
            <PreviewIcon className="size-7" aria-hidden="true" />
          </span>
          {(access.isPending || access.isFetching) && <Spinner />}
          {!access.isPending && !access.isFetching && (
            <p className="text-sm text-neutral-600">Preview unavailable.</p>
          )}
        </div>
      </div>
    );
  }

  if (block.type === 'IMAGE') {
    const alt = getString(block.content, 'alt');
    return (
      <LessonImage
        url={url}
        alt={alt}
        label={alt.trim() ? alt : (asset?.title ?? 'Lesson image')}
        caption={caption}
        size={mediaSize}
        onError={() => {
          if (requestedFreshLink.current) {
            setFailedUrl(url);
            return;
          }
          requestedFreshLink.current = true;
          void access.refetch().then((fresh) => {
            // The same link again cannot load either, so stop here instead of waiting forever.
            if (fresh.data?.url === url) setFailedUrl(url);
          });
        }}
      />
    );
  }

  return null;
}
