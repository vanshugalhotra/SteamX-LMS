// Editor for image, video and PDF blocks: live preview, size, file card and text fields.
import { lazy, Suspense, useId, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { Spinner } from '@/components/ui/spinner';
import { useAssetAccess } from '@/features/admin/assets/queries';
import type { Asset } from '@/features/admin/assets/model/types';
import { formatAssetSize } from '@/features/admin/assets/config/assets.config';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { LessonImage } from '@/components/lesson-content/LessonMedia';
import { frameStyle, MEDIA_SIZE_WIDTH } from '@/components/lesson-content/media';
import { getErrorMessage } from '@/lib/api-errors';
import { BLOCK_TEXT_MAX_LENGTH } from '../../config/lessons.config';
import {
  BLOCK_META,
  getBlockField,
  MEDIA_SIZES,
  PDF_DISPLAYS,
  type BlockContentField,
} from '../../model/blocks';
import type { LessonContentAsset, LessonContentBlock } from '../../model/types';
import { ControlRow, Segmented } from '../editor-ui';
import { AssetPickerDialog } from './AssetPickerDialog';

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

const SIZE_OPTIONS = MEDIA_SIZES.map((value) => ({
  value,
  label: value[0].toUpperCase() + value.slice(1),
}));

const PDF_DISPLAY_LABELS: Record<(typeof PDF_DISPLAYS)[number], string> = {
  card: 'Compact card',
  viewer: 'Scrolling viewer',
};
const PDF_DISPLAY_OPTIONS = PDF_DISPLAYS.map((value) => ({
  value,
  label: PDF_DISPLAY_LABELS[value],
}));

/** Lower-case noun with its article, as the placeholder and error messages need it. */
const ASSET_NOUN = {
  IMAGE: { noun: 'image', withArticle: 'an image' },
  VIDEO: { noun: 'video', withArticle: 'a video' },
  PDF: { noun: 'PDF', withArticle: 'a PDF' },
} as const;

// Common shapes get a friendly name; anything else shows its pixel size.
const KNOWN_RATIOS: [ratio: number, label: string][] = [
  [16 / 9, '16:9'],
  [4 / 3, '4:3'],
  [1, '1:1'],
  [9 / 16, '9:16'],
];

function describeShape(width: number, height: number) {
  const ratio = width / height;
  const known = KNOWN_RATIOS.find(([value]) => Math.abs(value - ratio) < 0.02);
  return known ? known[1] : `${String(width)} × ${String(height)}`;
}

// Existing references may stay after archiving or losing the file; flag them.
function assetNote(asset: LessonContentAsset): string | null {
  if (asset.status === 'ARCHIVED') return 'Archived';
  return asset.file?.status === 'READY' ? null : 'File not ready';
}

export function AssetBlockEditor({
  block,
  asset,
  invalid,
  disabled,
  nested = false,
  onPick,
  onFieldChange,
}: {
  block: LessonContentBlock;
  asset: LessonContentAsset | undefined;
  invalid: boolean;
  disabled: boolean;
  /** Inside a column the media fills the column, so the size control is hidden. */
  nested?: boolean;
  onPick: (asset: Asset) => void;
  onFieldChange: (key: BlockContentField, value: string) => void;
}) {
  const id = useId();
  const replaceButtonRef = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [videoSize, setVideoSize] = useState<{ width: number; height: number } | null>(null);
  const meta = BLOCK_META[block.type];
  // Archived assets stay in lessons, so they preview like any other with a READY file.
  const viewable = asset?.file?.status === 'READY';
  const access = useAssetAccess(block.type === 'IMAGE' && viewable ? asset.id : '');
  if (
    !meta?.assetType ||
    (block.type !== 'IMAGE' && block.type !== 'VIDEO' && block.type !== 'PDF')
  ) {
    return null;
  }

  const { noun, withArticle } = ASSET_NOUN[block.type];
  const size = MEDIA_SIZES.find((value) => value === block.content.size) ?? 'full';
  const caption = getBlockField(block, 'caption');
  const url = access.data?.url;
  const previewFailed = access.isError || (url !== undefined && failedUrl === url);
  const note = asset ? assetNote(asset) : null;
  const errorId = `${id}-error`;
  const openPicker = () => {
    setPicking(true);
  };
  const replaceButton = (
    <button
      ref={replaceButtonRef}
      type="button"
      className="lx-btn lx-btn-gh"
      aria-label={`Replace ${noun}`}
      disabled={disabled}
      onClick={openPicker}
    >
      Replace
    </button>
  );
  const sizeRow = (
    <ControlRow
      className="le-sz"
      label="Size"
      options={SIZE_OPTIONS}
      value={size}
      disabled={disabled}
      onChange={(value) => {
        onFieldChange('size', value);
      }}
    />
  );
  const fileSize = asset?.file ? formatAssetSize(asset.file.sizeBytes) : '';

  /** For images and videos. A PDF opens in the viewer below its file card. */
  const preview = (asset: LessonContentAsset) => {
    if (previewFailed) {
      return (
        <div className="le-ph" role="alert">
          <p>
            {access.isError
              ? getErrorMessage(access.error)
              : `The ${noun} preview couldn't be loaded.`}
          </p>
          <button
            type="button"
            className="lx-btn lx-btn-gh"
            disabled={access.isFetching}
            onClick={() => {
              setFailedUrl(null);
              void access.refetch();
            }}
          >
            Retry preview
          </button>
        </div>
      );
    }
    if (block.type === 'IMAGE' && url) {
      const alt = getBlockField(block, 'alt');
      return (
        <LessonImage
          url={url}
          alt={alt}
          label={alt.trim() ? alt : asset.title}
          caption={caption}
          size={size}
          onError={() => {
            setFailedUrl(url);
          }}
        />
      );
    }
    if (block.type === 'VIDEO' && viewable) {
      return (
        <figure className="lx-figure">
          <div
            className="lx-sized"
            style={{ '--sz': MEDIA_SIZE_WIDTH[size] } as CSSProperties}
            // The player keeps its <video> to itself; the file card needs the video's shape.
            onLoadedMetadataCapture={(event) => {
              const { videoWidth, videoHeight } = event.target as HTMLVideoElement;
              if (videoWidth && videoHeight)
                setVideoSize({ width: videoWidth, height: videoHeight });
            }}
          >
            <Suspense fallback={<Spinner />}>
              <LazyProtectedVideoPlayer
                key={asset.id}
                reference={{ kind: 'asset', assetId: asset.id }}
                title={asset.title}
              />
            </Suspense>
          </div>
          <figcaption>{caption}</figcaption>
        </figure>
      );
    }
    return (
      <figure className="lx-figure">
        {/* A soft teal frame stands in while there is nothing to show. */}
        <div className="lx-mf le-vf" style={frameStyle(size, null)}>
          {block.type === 'VIDEO' ? (
            <span className="lx-play" aria-hidden="true" />
          ) : (
            viewable && <Spinner />
          )}
        </div>
        <figcaption>{caption}</figcaption>
      </figure>
    );
  };

  return (
    <div>
      {!asset && (
        <>
          <div className="le-ph">
            <p>No {noun} chosen</p>
            <button
              type="button"
              className="lx-btn lx-btn-pr"
              disabled={disabled}
              aria-describedby={invalid ? errorId : undefined}
              onClick={openPicker}
            >
              <LessonIcon name="library" />
              Choose from Asset Library
            </button>
          </div>
          {invalid && (
            <p id={errorId} role="alert" className="le-err">
              <LessonIcon name="warning" />
              Choose {withArticle} to save this block.
            </p>
          )}
        </>
      )}

      {asset && block.type !== 'PDF' && (
        <>
          {preview(asset)}
          {block.type === 'IMAGE' ? (
            <div className="le-ctl">
              {!nested && (
                <>
                  <span aria-hidden="true">Size</span>
                  <Segmented
                    label="Size"
                    options={SIZE_OPTIONS}
                    value={size}
                    disabled={disabled}
                    onChange={(value) => {
                      onFieldChange('size', value);
                    }}
                  />
                </>
              )}
              {replaceButton}
              {note && <span className="lx-pill lx-pill-er">{note}</span>}
            </div>
          ) : (
            sizeRow
          )}
          {block.type === 'IMAGE' && (
            <p className="le-mt le-note">
              Phones always show full width. Images are never enlarged past their real size, and
              very tall ones are scaled down to fit a 420 px height. Students tap to zoom.
            </p>
          )}
          {block.type === 'VIDEO' && (
            <div className="le-as">
              <span className="le-th le-th-video" aria-hidden="true">
                <LessonIcon name="video" />
              </span>
              <p>
                <span className="le-as-name">{asset.title}</span>
                <br />
                <span className="le-as-sub">
                  {[
                    'Video',
                    fileSize,
                    nested
                      ? 'fills its column'
                      : videoSize && describeShape(videoSize.width, videoSize.height),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
              {note && <span className="lx-pill lx-pill-er">{note}</span>}
              {replaceButton}
            </div>
          )}
        </>
      )}

      {asset && block.type === 'PDF' && (
        <>
          <div className="le-as">
            <span className="le-pg" aria-hidden="true">
              PDF
            </span>
            <p>
              <span className="le-as-name">{asset.title}</span>
              <br />
              <span className="le-as-sub">{fileSize}</span>
            </p>
            {note && <span className="lx-pill lx-pill-er">{note}</span>}
            {viewable && (
              <button
                type="button"
                className="lx-btn lx-btn-gh"
                aria-expanded={pdfOpen}
                aria-controls={pdfOpen ? `${id}-pdf` : undefined}
                onClick={() => {
                  setPdfOpen((open) => !open);
                }}
              >
                {pdfOpen ? 'Close' : 'Open'}
              </button>
            )}
            {replaceButton}
          </div>
          {pdfOpen && viewable && (
            <div id={`${id}-pdf`} className="le-pdfv">
              <Suspense
                fallback={
                  <div
                    className="grid min-h-64 place-items-center"
                    role="status"
                    aria-label="Loading protected PDF viewer"
                  >
                    <Spinner />
                  </div>
                }
              >
                <LazyProtectedPdfViewer
                  key={asset.id}
                  reference={{ kind: 'asset', assetId: asset.id }}
                  title={asset.title}
                />
              </Suspense>
            </div>
          )}
          <ControlRow
            label="Show as"
            options={PDF_DISPLAY_OPTIONS}
            value={PDF_DISPLAYS.find((value) => value === block.content.display) ?? 'viewer'}
            disabled={disabled}
            onChange={(value) => {
              onFieldChange('display', value);
            }}
          />
          <p className="le-mt le-note">
            {block.content.display === 'card'
              ? 'Students see this card and open the PDF when they need it.'
              : 'Students scroll through the PDF right inside the lesson.'}
          </p>
        </>
      )}

      {meta.fields && (
        <div className="le-f2">
          {meta.fields.map(({ key, label }) => (
            <label key={key} className="le-fl">
              {label}
              <input
                className="le-in"
                maxLength={BLOCK_TEXT_MAX_LENGTH}
                readOnly={disabled}
                value={getBlockField(block, key)}
                placeholder={
                  key === 'alt' ? 'Describe the image for screen readers' : 'Add a caption'
                }
                onChange={(event) => {
                  onFieldChange(key, event.target.value);
                }}
              />
            </label>
          ))}
        </div>
      )}

      {picking && (
        <AssetPickerDialog
          assetType={meta.assetType}
          title={`Choose ${withArticle}`}
          confirmLabel={`Use ${noun}`}
          onSelect={onPick}
          onClose={() => {
            flushSync(() => {
              setPicking(false);
            });
            // The first choice removes the button that opened this dialog.
            replaceButtonRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
