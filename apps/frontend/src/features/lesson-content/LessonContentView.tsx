// Read-only lesson renderer used by the student lesson page and the editor's Preview mode.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { scrollToElement } from '@/lib/scroll';
import { cn } from '@/lib/utils';
import { ContentsList } from './view/ContentsList';
import type { LessonAsset, LessonBlock, LessonReference, UseAssetUrl } from './view/lesson-block';
import { collectHeadings, MIN_CONTENTS_HEADINGS } from './view/lesson-headings';
import { LessonBlockView } from './view/LessonBlockView';
import { matchesNarrow, useNarrowBox, useNarrowViewport } from './view/use-narrow';
import './lesson-content.css';

/** Narrower than this, the contents go above the lesson and columns stack. */
const MIN_CONTENTS_BESIDE_PX = 680;
const MIN_COLUMNS_PX = 440;

export function LessonContentView({
  blocks,
  assets,
  useAssetUrl,
  lessonReference,
}: {
  blocks: LessonBlock[];
  assets: Record<string, LessonAsset | undefined>;
  useAssetUrl: UseAssetUrl;
  lessonReference?: LessonReference;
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
