import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import { ChevronDown, FileText, Image as ImageIcon, Lightbulb, Menu, ZoomIn } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { getErrorMessage } from '@/lib/api-errors';
import { scrollToElement } from '@/lib/scroll';
import type { WatermarkIdentity } from './Watermark';
import type { ProtectedPdfReference } from './ProtectedPdfViewer';
import type { ProtectedVideoReference } from './ProtectedVideoPlayer';
import { RICH_TEXT_CONTENT_CLASS, RICH_TEXT_EXTENSIONS } from './rich-text-extensions';
import {
  COLUMN_GAPS,
  COLUMN_GAP_CLASS,
  COLUMN_SPLITS,
  COLUMN_SPLIT_CLASS,
  MEDIA_SIZES,
} from './content-options';

const LazyProtectedPdfViewer = lazy(() =>
  import('./ProtectedPdfViewer').then(({ ProtectedPdfViewer }) => ({
    default: ProtectedPdfViewer,
  })),
);

const LazyProtectedVideoPlayer = lazy(() =>
  import('./ProtectedVideoPlayer').then(({ ProtectedVideoPlayer }) => ({
    default: ProtectedVideoPlayer,
  })),
);

interface LessonBlock {
  id: string;
  type: string;
  assetId?: string;
  content: Record<string, unknown>;
  columns?: [LessonBlock | null, LessonBlock | null];
}

interface LessonAsset {
  id: string;
  title: string;
  status?: string;
  file?: { status: string; originalFilename?: string | null } | null;
}

interface AssetUrlQuery {
  data?: { url: string; viewer?: WatermarkIdentity };
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

type UseAssetUrl = (assetId: string) => AssetUrlQuery;

const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
const PROSE_CLASS =
  'min-w-0 max-w-full break-words text-sm leading-7 [&_.ProseMirror]:min-w-0 [&_.ProseMirror]:outline-none [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:leading-tight sm:[&_h1]:text-2xl ' +
  '[&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold ' +
  '[&_a]:text-primary [&_a]:underline ' +
  RICH_TEXT_CONTENT_CLASS;

interface TocHeading {
  id: string;
  label: string;
  level: number;
}

interface HeadingCollection {
  headings: TocHeading[];
  idsByBlock: Map<string, string[]>;
  nextId: number;
  prefix: string;
}

function nodeText(node: JSONContent): string {
  return (node.text ?? '') + (node.content ?? []).map(nodeText).join('');
}

function collectDocHeadings(value: unknown, blockId: string, collection: HeadingCollection) {
  const document = getDocument(value);
  const ids: string[] = [];
  const visit = (node: JSONContent) => {
    if (node.type === 'heading') {
      const id = `${collection.prefix}-heading-${String(collection.nextId)}`;
      collection.nextId += 1;
      const label = nodeText(node).trim();
      ids.push(id);
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 2;
      if (label) collection.headings.push({ id, label, level });
      return;
    }
    node.content?.forEach(visit);
  };
  document.content?.forEach(visit);
  collection.idsByBlock.set(blockId, ids);
}

function collectBlockHeadings(block: LessonBlock, collection: HeadingCollection) {
  if (block.type === 'RICH_TEXT') {
    collectDocHeadings(block.content.doc, block.id, collection);
  } else if (block.type === 'ACCORDION') {
    const body = block.content.body;
    const doc = typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
    collectDocHeadings(doc, block.id, collection);
  }
  block.columns?.forEach((child) => {
    if (child) collectBlockHeadings(child, collection);
  });
}

function collectHeadings(blocks: LessonBlock[], prefix: string): HeadingCollection {
  const collection: HeadingCollection = {
    headings: [],
    idsByBlock: new Map(),
    nextId: 0,
    prefix,
  };
  blocks.forEach((block) => {
    collectBlockHeadings(block, collection);
  });
  return collection;
}

function isNarrowViewport() {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1023px)').matches
  );
}

function getDocument(value: unknown): JSONContent {
  if (typeof value !== 'object' || value === null || !('type' in value)) return EMPTY_DOC;
  return value as JSONContent;
}

function getString(content: Record<string, unknown>, key: string) {
  const value = content[key];
  return typeof value === 'string' ? value : '';
}

function getOption<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function RichTextView({ value, headingIds }: { value: unknown; headingIds: string[] }) {
  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: getDocument(value),
    editable: false,
    editorProps: { attributes: { 'aria-label': 'Lesson text' } },
  });

  useEffect(() => {
    editor.view.dom.querySelectorAll('h1, h2, h3').forEach((heading, index) => {
      const id = headingIds.at(index);
      if (id) heading.id = id;
    });
    editor.view.dom
      .querySelectorAll<HTMLLIElement>('ul[data-type="taskList"] > li')
      .forEach((item) => {
        const taskText = item.querySelector('div > p')?.textContent;
        if (!taskText?.replace(/[\s\u200B\uFEFF]/g, '')) item.hidden = true;
      });
    // Checklists are display-only; keep students from tabbing to boxes that cannot change.
    editor.view.dom.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
      box.disabled = true;
    });
  }, [editor, headingIds]);

  return (
    <article className={`w-full max-w-3xl ${PROSE_CLASS}`}>
      <EditorContent editor={editor} />
    </article>
  );
}

function AssetBlockView({
  block,
  asset,
  useAssetUrl,
  lessonReference,
}: {
  block: LessonBlock;
  asset: LessonAsset | undefined;
  useAssetUrl: UseAssetUrl;
  lessonReference?: { deliveryId: string; lessonId: string };
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const { dialogRef: zoomDialogRef, close: closeZoomDialog } = useNativeDialog(zoomOpen);
  const assetId = block.assetId ?? '';
  const archived = asset?.status === 'ARCHIVED';
  const notReady = asset?.file !== undefined && asset.file?.status !== 'READY';
  const ready = Boolean(assetId) && !archived && !notReady;
  const access = useAssetUrl(block.type === 'IMAGE' && ready ? assetId : '');
  // TODO: Refresh signed URLs on expiry.
  const url = access.data?.url;
  const caption = getString(block.content, 'caption');
  const mediaSize = getOption(MEDIA_SIZES, block.content.size, 'full');
  // Unsized media keeps its original width: images were capped at 3xl, videos filled the column.
  const fullSizeClass = block.type === 'IMAGE' ? 'max-w-3xl' : 'max-w-full';
  const mediaSizeClass =
    mediaSize === 'small' ? 'max-w-xs' : mediaSize === 'medium' ? 'max-w-xl' : fullSizeClass;
  const PreviewIcon = block.type === 'IMAGE' ? ImageIcon : FileText;

  if (!assetId) return <p className="text-sm text-gray-600">No file chosen.</p>;
  if (archived) return <p className="text-sm text-gray-600">This file has been archived.</p>;
  if (notReady) return <p className="text-sm text-gray-600">This file is not ready to preview.</p>;

  if (block.type === 'VIDEO') {
    const reference: ProtectedVideoReference = lessonReference
      ? {
          kind: 'lesson',
          deliveryId: lessonReference.deliveryId,
          lessonId: lessonReference.lessonId,
          assetId,
        }
      : { kind: 'asset', assetId };
    const playerKey =
      reference.kind === 'lesson'
        ? `lesson:${reference.deliveryId}:${reference.lessonId}:${reference.assetId}`
        : `asset:${reference.assetId}`;
    return (
      <figure>
        <div className={`mx-auto w-full ${mediaSizeClass}`}>
          <Suspense
            fallback={
              <div
                className="grid aspect-video place-items-center rounded-2xl bg-brand-navy"
                role="status"
                aria-label="Loading protected video player"
              >
                <Spinner />
              </div>
            }
          >
            <LazyProtectedVideoPlayer
              key={playerKey}
              reference={reference}
              title={asset?.title ?? 'Lesson video'}
            />
          </Suspense>
        </div>
        {caption && <figcaption className="mt-2 text-sm text-gray-600">{caption}</figcaption>}
      </figure>
    );
  }

  if (block.type === 'PDF') {
    const reference: ProtectedPdfReference = lessonReference
      ? {
          kind: 'lesson',
          deliveryId: lessonReference.deliveryId,
          lessonId: lessonReference.lessonId,
          assetId,
        }
      : { kind: 'asset', assetId };
    const viewerKey =
      reference.kind === 'lesson'
        ? `lesson:${reference.deliveryId}:${reference.lessonId}:${reference.assetId}`
        : `asset:${reference.assetId}`;
    return (
      <figure>
        <Suspense
          fallback={
            <div
              className="grid min-h-64 place-items-center rounded-2xl bg-brand-side"
              role="status"
              aria-label="Loading protected PDF viewer"
            >
              <Spinner />
            </div>
          }
        >
          <LazyProtectedPdfViewer
            key={viewerKey}
            reference={reference}
            title={asset?.title ?? 'Lesson PDF'}
          />
        </Suspense>
        {caption && <figcaption className="mt-2 text-sm text-gray-600">{caption}</figcaption>}
      </figure>
    );
  }

  if (access.isError || (url !== undefined && failedUrl === url)) {
    return (
      <div className="space-y-3">
        <Alert>
          {access.isError ? getErrorMessage(access.error) : "The preview couldn't be loaded."}
        </Alert>
        <Button
          type="button"
          variant="secondary"
          disabled={access.isFetching}
          onClick={() => {
            setFailedUrl(null);
            void access.refetch();
          }}
        >
          Retry preview
        </Button>
      </div>
    );
  }

  if (url === undefined) {
    return (
      <div
        className="grid min-h-48 place-items-center rounded-2xl bg-brand-side"
        role="status"
        aria-live="polite"
        aria-label="Loading lesson file"
      >
        <div className="flex flex-col items-center gap-3">
          <span className="grid size-14 place-items-center rounded-2xl bg-brand-coral/15 text-brand-coral">
            <PreviewIcon className="size-7" aria-hidden="true" />
          </span>
          {(access.isPending || access.isFetching) && <Spinner />}
          {!access.isPending && !access.isFetching && (
            <p className="text-sm text-gray-600">Preview unavailable.</p>
          )}
        </div>
      </div>
    );
  }

  const onMediaError = () => {
    setFailedUrl(url);
  };
  const figcaption = caption ? (
    <figcaption className="mt-2 text-sm text-gray-600">{caption}</figcaption>
  ) : null;

  if (block.type === 'IMAGE') {
    const alt = getString(block.content, 'alt');
    const imageLabel = alt.trim() ? alt : (asset?.title ?? 'Lesson image');
    return (
      <figure>
        <button
          type="button"
          aria-label={`Enlarge image: ${imageLabel}`}
          className={`group relative mx-auto block w-full ${mediaSizeClass} cursor-zoom-in rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring`}
          onClick={() => {
            setZoomOpen(true);
          }}
        >
          <img
            src={url}
            alt={getString(block.content, 'alt')}
            loading="lazy"
            onError={onMediaError}
            className="mx-auto max-h-96 w-full rounded-xl object-contain"
          />
          <ZoomIn
            className="absolute bottom-3 right-3 size-8 rounded-full bg-brand-navy/80 p-2 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            aria-hidden="true"
          />
        </button>
        {figcaption}
        <dialog
          ref={zoomDialogRef}
          aria-label={`Enlarged image: ${imageLabel}`}
          className="m-auto max-h-[92vh] max-w-[94vw] rounded-2xl border border-brand-line bg-white p-3 shadow-2xl backdrop:bg-ink/70"
          onClose={() => {
            setZoomOpen(false);
          }}
        >
          {zoomOpen && (
            <img
              src={url}
              alt={getString(block.content, 'alt')}
              className="max-h-[82vh] max-w-[90vw] object-contain"
            />
          )}
          <div className="mt-2 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                closeZoomDialog();
                setZoomOpen(false);
              }}
            >
              Close enlarged image
            </Button>
          </div>
        </dialog>
      </figure>
    );
  }

  return null;
}

function LessonBlockView({
  block,
  assets,
  useAssetUrl,
  lessonReference,
  headingIdsByBlock,
}: {
  block: LessonBlock;
  assets: Record<string, LessonAsset | undefined>;
  useAssetUrl: UseAssetUrl;
  lessonReference?: { deliveryId: string; lessonId: string };
  headingIdsByBlock: Map<string, string[]>;
}) {
  switch (block.type) {
    case 'RICH_TEXT':
      return (
        <RichTextView
          value={block.content.doc}
          headingIds={headingIdsByBlock.get(block.id) ?? []}
        />
      );
    case 'ACCORDION': {
      const body = block.content.body;
      const bodyDoc =
        typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
      const title = getString(block.content, 'title') || 'More information';
      const hint = block.content.variant === 'hint';
      return (
        <details
          data-variant={hint ? 'hint' : 'default'}
          className="group/accordion min-w-0 rounded-2xl border border-brand-line bg-brand-side p-4"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg font-medium outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              {hint ? (
                <>
                  <span className="inline-flex items-center gap-2 rounded-full bg-brand-draft px-3 py-1.5 text-sm font-semibold text-brand-draft-ink group-open/accordion:hidden">
                    <Lightbulb className="size-4 shrink-0" aria-hidden="true" />
                    {title}
                  </span>
                  <span className="hidden items-center gap-2 rounded-full border border-brand-accent bg-white px-3 py-1.5 text-sm font-semibold text-brand-navy group-open/accordion:inline-flex">
                    <Lightbulb className="size-4 shrink-0" aria-hidden="true" />
                    Hide
                  </span>
                </>
              ) : (
                title
              )}
            </span>
            {!hint && (
              <ChevronDown
                className="size-3.5 shrink-0 transition-transform group-open/accordion:rotate-180"
                aria-hidden="true"
              />
            )}
          </summary>
          <div
            className={
              hint
                ? 'mt-3 rounded-2xl border border-dashed border-brand-accent bg-white px-4 py-6'
                : 'pt-3'
            }
          >
            <RichTextView value={bodyDoc} headingIds={headingIdsByBlock.get(block.id) ?? []} />
          </div>
        </details>
      );
    }
    case 'TWO_COLUMN': {
      const gap = getOption(COLUMN_GAPS, block.content.gap, 'medium');
      const split = getOption(COLUMN_SPLITS, block.content.split, '50-50');
      const gapClass = COLUMN_GAP_CLASS[gap];
      const splitClass = COLUMN_SPLIT_CLASS[split];
      return (
        <div
          className={`grid min-w-0 max-w-full grid-cols-1 ${gapClass} rounded-2xl bg-brand-side p-3 sm:p-5 ${splitClass}`}
        >
          {(block.columns ?? [null, null]).map((child, index) => (
            <section key={index} aria-label={`Column ${String(index + 1)}`} className="min-w-0">
              {child && (
                <LessonBlockView
                  block={child}
                  assets={assets}
                  useAssetUrl={useAssetUrl}
                  lessonReference={lessonReference}
                  headingIdsByBlock={headingIdsByBlock}
                />
              )}
            </section>
          ))}
        </div>
      );
    }
    case 'IMAGE':
    case 'VIDEO':
    case 'PDF':
      return (
        <AssetBlockView
          block={block}
          asset={block.assetId ? assets[block.assetId] : undefined}
          useAssetUrl={useAssetUrl}
          lessonReference={lessonReference}
        />
      );
    default:
      return (
        <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
          This content block can’t be previewed.
        </p>
      );
  }
}

export function LessonContentView({
  blocks,
  assets,
  useAssetUrl,
  lessonReference,
}: {
  blocks: LessonBlock[];
  assets: Record<string, LessonAsset | undefined>;
  useAssetUrl: UseAssetUrl;
  lessonReference?: { deliveryId: string; lessonId: string };
}) {
  const contentsId = useId().replaceAll(':', '');
  const rootRef = useRef<HTMLElement>(null);
  const headingCollection = useMemo(
    () => collectHeadings(blocks, contentsId),
    [blocks, contentsId],
  );
  const hasContents = headingCollection.headings.length >= 3;
  const [activeHeading, setActiveHeading] = useState(headingCollection.headings[0]?.id ?? '');
  // On phones the contents sit above the lesson, so start collapsed to keep the text in view.
  const [contentsOpen, setContentsOpen] = useState(
    () =>
      typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 1023px)').matches,
  );
  const minLevel = Math.min(...headingCollection.headings.map((heading) => heading.level));

  useEffect(() => {
    if (!hasContents) return;
    const updateActiveHeading = () => {
      const visibleHeadings = headingCollection.headings.filter((heading) => {
        const element = rootRef.current?.querySelector<HTMLElement>(`#${heading.id}`);
        const collapsedDetails = element?.closest('details:not([open])');
        return element && !collapsedDetails;
      });
      const positions = visibleHeadings.map((heading) => ({
        heading,
        rect: rootRef.current
          ?.querySelector<HTMLElement>(`#${heading.id}`)
          ?.getBoundingClientRect(),
      }));
      const hasLayout = positions.some(({ rect }) => rect && (rect.top !== 0 || rect.bottom !== 0));
      const active = hasLayout
        ? (positions.filter(({ rect }) => rect && rect.top <= 160).at(-1)?.heading ??
          visibleHeadings.at(0))
        : visibleHeadings.at(0);
      setActiveHeading(active?.id ?? headingCollection.headings.at(0)?.id ?? '');
    };
    updateActiveHeading();
    window.addEventListener('scroll', updateActiveHeading, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActiveHeading);
    };
  }, [hasContents, headingCollection]);

  return (
    <section
      ref={rootRef}
      aria-label="Lesson preview"
      className={`w-full min-w-0 max-w-full ${hasContents ? 'grid gap-8 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:items-start lg:gap-10' : ''}`}
    >
      {hasContents && (
        <aside className="order-first min-w-0 lg:sticky lg:top-4 lg:self-start">
          <h2 className="text-sm font-semibold">
            <button
              type="button"
              aria-label={`${contentsOpen ? 'Collapse' : 'Expand'} lesson contents`}
              aria-expanded={contentsOpen}
              aria-controls={`${contentsId}-contents-nav`}
              className="flex items-center gap-3 rounded-lg text-left text-brand-navy outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setContentsOpen((open) => !open);
              }}
            >
              <Menu className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
              Contents
            </button>
          </h2>
          <nav
            id={`${contentsId}-contents-nav`}
            aria-label="Lesson contents"
            hidden={!contentsOpen}
            className="mt-2 border-l-2 border-brand-line"
          >
            <ol>
              {headingCollection.headings.map((heading) => (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    aria-current={activeHeading === heading.id ? 'location' : undefined}
                    style={{
                      paddingLeft: `${String(0.75 + Math.min(heading.level - minLevel, 2) * 0.75)}rem`,
                    }}
                    className={`-ml-0.5 block border-l-2 py-1.5 pr-3 text-xs leading-snug outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring ${
                      activeHeading === heading.id
                        ? 'border-brand-primary font-semibold text-brand-navy'
                        : 'border-transparent text-gray-500'
                    }`}
                    onClick={(event) => {
                      event.preventDefault();
                      const target = rootRef.current?.querySelector<HTMLElement>(`#${heading.id}`);
                      if (!target) return;
                      target.closest('details')?.setAttribute('open', '');
                      scrollToElement(target);
                      setActiveHeading(heading.id);
                      if (isNarrowViewport()) setContentsOpen(false);
                    }}
                  >
                    {heading.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      )}
      <div className="min-w-0 max-w-full space-y-8">
        {blocks.length === 0 ? (
          <p className="rounded-2xl bg-gray-50 p-6 text-center text-sm text-gray-600">
            This lesson is empty.
          </p>
        ) : (
          blocks.map((block) => (
            <LessonBlockView
              key={block.id}
              block={block}
              assets={assets}
              useAssetUrl={useAssetUrl}
              lessonReference={lessonReference}
              headingIdsByBlock={headingCollection.idsByBlock}
            />
          ))
        )}
      </div>
    </section>
  );
}
