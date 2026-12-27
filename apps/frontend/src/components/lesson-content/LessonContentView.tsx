// Read-only lesson renderer used by the student lesson page and the editor's Preview mode.
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import type { JSONContent } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { getErrorMessage, isRetryable } from '@/lib/api-errors';
import { scrollToElement } from '@/lib/scroll';
import { cn } from '@/lib/utils';
import type { WatermarkIdentity } from './Watermark';
import { getReferenceKey, type ProtectedMediaReference } from './protected-access';
import { RICH_TEXT_CONTENT_CLASS, RICH_TEXT_EXTENSIONS } from './rich-text-extensions';
import {
  COLUMN_GAP_PX,
  COLUMN_GAPS,
  COLUMN_SPLIT_TRACKS,
  COLUMN_SPLITS,
  getAccordionBody,
  MEDIA_SIZES,
  PDF_DISPLAYS,
} from './content-options';
import { LessonIcon } from './lesson-icons';
import { LessonImage } from './LessonMedia';
import { MEDIA_SIZE_WIDTH } from './media';
import './lesson-content.css';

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
  refetch: () => Promise<{ data?: { url: string } }>;
}

type UseAssetUrl = (assetId: string) => AssetUrlQuery;

const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
/** The student contents list appears once a lesson has this many headings. */
export const MIN_CONTENTS_HEADINGS = 3;
const NARROW_QUERY = '(max-width: 1000px)';
/** Narrower than this, the contents go above the lesson and columns stack. */
const MIN_CONTENTS_BESIDE_PX = 680;
const MIN_COLUMNS_PX = 440;
const COPIED_RESET_MS = 1600;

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

// Headings inside accordions stay hidden until opened, so they are left out of the contents.
function collectBlockHeadings(block: LessonBlock, collection: HeadingCollection) {
  if (block.type === 'RICH_TEXT') collectDocHeadings(block.content.doc, block.id, collection);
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

function matchesNarrow() {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_QUERY).matches;
}

function useNarrowViewport() {
  const [narrow, setNarrow] = useState(matchesNarrow);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(NARROW_QUERY);
    const update = () => {
      setNarrow(query.matches);
    };
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
    };
  }, []);
  return narrow;
}

/** True while the element is narrower than `minWidth`, however wide the screen is. */
function useNarrowBox(ref: RefObject<HTMLElement | null>, minWidth: number) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      // Zero means hidden, not narrow.
      if (width > 0) setNarrow(width < minWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref, minWidth]);
  return narrow;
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

const COPY_ICON =
  '<svg class="lx-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg>';

/** Adds the student-only Copy button to each code block's language bar. */
function addCopyButtons(root: HTMLElement) {
  root.querySelectorAll('.lesson-code-language').forEach((bar) => {
    if (bar.querySelector('.lx-copy')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lx-copy';
    button.innerHTML = `${COPY_ICON}<span>Copy</span>`;
    bar.append(button);
  });
}

function copyCode(button: HTMLElement) {
  const code = button.closest('.lesson-code-block')?.querySelector('code')?.textContent ?? '';
  const label = button.querySelector('span');
  void navigator.clipboard
    .writeText(code.replace(/\n$/, ''))
    .then(() => {
      button.dataset.done = '';
      if (label) label.textContent = 'Copied';
      setTimeout(() => {
        delete button.dataset.done;
        if (label) label.textContent = 'Copy';
      }, COPIED_RESET_MS);
    })
    .catch(() => undefined);
}

/** Marks tables wider than their block so the "swipe sideways" hint shows. */
function markWideTables(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.tableWrapper').forEach((wrapper) => {
    const table = wrapper.querySelector('table');
    const wide = table ? table.scrollWidth > table.clientWidth + 1 : false;
    if (wide) wrapper.dataset.overflow = '';
    else delete wrapper.dataset.overflow;
  });
}

export function RichTextView({
  value,
  headingIds = [],
}: {
  value: unknown;
  headingIds?: string[];
}) {
  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: getDocument(value),
    editable: false,
    editorProps: { attributes: { 'aria-label': 'Lesson text' } },
  });

  // The editor's live accordion preview passes a new document on every keystroke.
  useEffect(() => {
    const next = getDocument(value);
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(next)) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    const root = editor.view.dom;
    root.querySelectorAll('h1, h2, h3').forEach((heading, index) => {
      const id = headingIds.at(index);
      if (id) heading.id = id;
    });
    root.querySelectorAll<HTMLLIElement>('ul[data-type="taskList"] > li').forEach((item) => {
      const taskText = item.querySelector('div > p')?.textContent;
      if (!taskText?.replace(/[\s\u200B\uFEFF]/g, '')) item.hidden = true;
    });
    // Checklists are display-only; keep students from tabbing to boxes that cannot change.
    root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
      box.disabled = true;
    });
    addCopyButtons(root);
    markWideTables(root);
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('.lx-copy') : null;
      if (button instanceof HTMLElement) copyCode(button);
    };
    root.addEventListener('click', onClick);
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            markWideTables(root);
          })
        : null;
    observer?.observe(root);
    return () => {
      root.removeEventListener('click', onClick);
      observer?.disconnect();
    };
  }, [editor, headingIds, value]);

  return (
    <article className={`w-full min-w-0 max-w-full ${RICH_TEXT_CONTENT_CLASS}`}>
      <EditorContent editor={editor} />
    </article>
  );
}

/** Student view of an accordion or a hint / reveal-answer block. */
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

function AccordionView({ title, hint, body }: { title: string; hint: boolean; body: unknown }) {
  const [revealed, setRevealed] = useState(false);
  const contentId = useId();

  if (hint) {
    const label = title.trim() || 'Show hint';
    const icon = /answer|reveal|solution/i.test(label) ? 'eye' : 'hint';
    return (
      <div className="lx-hnt" data-variant="hint">
        <button
          type="button"
          className="lx-hb"
          aria-expanded={revealed}
          aria-controls={contentId}
          onClick={() => {
            setRevealed((open) => !open);
          }}
        >
          <LessonIcon name={icon} />
          <span>{revealed ? 'Hide' : label}</span>
        </button>
        <div id={contentId} className="lx-hbx" hidden={!revealed}>
          <RichTextView value={body} />
        </div>
      </div>
    );
  }

  return (
    <details className="lx-acd" data-variant="default">
      <summary>
        <span className="min-w-0">
          {title.trim() || <span className="text-xs text-neutral-500">Untitled section</span>}
        </span>
        <LessonIcon name="down" />
      </summary>
      <div className="lx-acb">
        <RichTextView value={body} />
      </div>
    </details>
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
    case 'ACCORDION':
      return (
        <AccordionView
          title={getString(block.content, 'title')}
          hint={block.content.variant === 'hint'}
          body={getAccordionBody(block.content)}
        />
      );
    case 'TWO_COLUMN': {
      const gap = getOption(COLUMN_GAPS, block.content.gap, 'medium');
      const split = getOption(COLUMN_SPLITS, block.content.split, '50-50');
      return (
        <div
          data-gap={gap}
          data-split={split}
          className="grid min-w-0 max-w-full grid-cols-1 min-[1001px]:grid-cols-(--lx-split)"
          style={
            {
              gap: COLUMN_GAP_PX[gap],
              '--lx-split': COLUMN_SPLIT_TRACKS[split],
            } as CSSProperties
          }
        >
          {(block.columns ?? [null, null]).map((child, index) => (
            <section
              key={index}
              aria-label={`Column ${String(index + 1)}`}
              className="lx-mini min-w-0"
            >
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
        <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-600">
          This content block can’t be previewed.
        </p>
      );
  }
}

function ContentsList({
  id,
  headings,
  activeHeading,
  open,
  card,
  onToggle,
  onNavigate,
}: {
  id: string;
  headings: TocHeading[];
  activeHeading: string;
  open: boolean;
  card: boolean;
  onToggle: () => void;
  onNavigate: (heading: TocHeading) => void;
}) {
  const minLevel = Math.min(...headings.map((heading) => heading.level));
  return (
    <aside
      className={cn('lx-toc', !card && 'sticky top-[calc(var(--lx-sticky-offset,0px)+16px)]')}
      data-card={card ? '' : undefined}
    >
      <button
        type="button"
        className="lx-toc-toggle"
        aria-label={`${open ? 'Collapse' : 'Expand'} lesson contents`}
        aria-expanded={open}
        aria-controls={`${id}-contents-nav`}
        onClick={onToggle}
      >
        <LessonIcon name="contents" />
        <span>
          Contents
          {card && <span className="lx-toc-count">{` · ${String(headings.length)} sections`}</span>}
        </span>
        <LessonIcon name="down" className="lx-chev" />
      </button>
      <nav id={`${id}-contents-nav`} aria-label="Lesson contents" hidden={!open}>
        <ol>
          {headings.map((heading) => (
            <li key={heading.id} className={`lx-l${String(Math.min(heading.level - minLevel, 2))}`}>
              <a
                href={`#${heading.id}`}
                aria-current={activeHeading === heading.id ? 'location' : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate(heading);
                }}
              >
                {heading.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  );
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
  const hasContents = headingCollection.headings.length >= MIN_CONTENTS_HEADINGS;
  const narrowViewport = useNarrowViewport();
  const narrowBox = useNarrowBox(rootRef, MIN_CONTENTS_BESIDE_PX);
  const narrow = narrowViewport || narrowBox;
  const bodyRef = useRef<HTMLDivElement>(null);
  const stackColumns = useNarrowBox(bodyRef, MIN_COLUMNS_PX);
  const [activeHeading, setActiveHeading] = useState(headingCollection.headings[0]?.id ?? '');
  // On phones the contents sit above the lesson, so they start collapsed to keep the text in view.
  const [contentsOpen, setContentsOpen] = useState(() => !matchesNarrow());
  const sideBySide = hasContents && contentsOpen && !narrow;

  useEffect(() => {
    if (!hasContents) return;
    const updateActiveHeading = () => {
      const root = rootRef.current;
      if (!root) return;
      const offset = parseFloat(getComputedStyle(root).getPropertyValue('--lx-sticky-offset')) || 0;
      const visibleHeadings = headingCollection.headings.filter((heading) =>
        root.querySelector<HTMLElement>(`#${heading.id}`),
      );
      const positions = visibleHeadings.map((heading) => ({
        heading,
        rect: root.querySelector<HTMLElement>(`#${heading.id}`)?.getBoundingClientRect(),
      }));
      const hasLayout = positions.some(({ rect }) => rect && (rect.top !== 0 || rect.bottom !== 0));
      const active = hasLayout
        ? (positions.filter(({ rect }) => rect && rect.top <= offset + 60).at(-1)?.heading ??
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

  const contents = hasContents ? (
    <ContentsList
      id={contentsId}
      headings={headingCollection.headings}
      activeHeading={activeHeading}
      open={contentsOpen}
      card={!sideBySide}
      onToggle={() => {
        setContentsOpen((open) => !open);
      }}
      onNavigate={(heading) => {
        const target = rootRef.current?.querySelector<HTMLElement>(`#${heading.id}`);
        if (!target) return;
        scrollToElement(target);
        setActiveHeading(heading.id);
        if (narrow) setContentsOpen(false);
      }}
    />
  ) : null;

  return (
    <section
      ref={rootRef}
      aria-label="Lesson preview"
      className={cn(
        'lesson-ui w-full min-w-0 max-w-full',
        sideBySide
          ? 'grid grid-cols-[200px_minmax(0,760px)] items-start justify-center gap-10'
          : 'mx-auto max-w-205',
      )}
    >
      {contents}
      <div
        ref={bodyRef}
        data-stack-columns={stackColumns ? '' : undefined}
        className="min-w-0 max-w-full"
      >
        {blocks.length === 0 ? (
          <p className="rounded-lg bg-neutral-50 p-6 text-center text-sm text-neutral-600">
            This lesson is empty.
          </p>
        ) : (
          blocks.map((block) => (
            <div key={block.id} className="py-2.5">
              <LessonBlockView
                block={block}
                assets={assets}
                useAssetUrl={useAssetUrl}
                lessonReference={lessonReference}
                headingIdsByBlock={headingCollection.idsByBlock}
              />
            </div>
          ))
        )}
      </div>
    </section>
  );
}
