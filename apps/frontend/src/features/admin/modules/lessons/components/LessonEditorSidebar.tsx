// Editor side panel: block outline, contents-list progress and a few tips.
import { useMemo, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { LessonIcon, type LessonIconName } from '@/components/lesson-content/lesson-icons';
import { MIN_CONTENTS_HEADINGS } from '@/components/lesson-content/view/lesson-headings';
import { plural } from '@/lib/plural';
import { scrollToElement } from '@/lib/scroll';
import {
  BLOCK_META,
  blockAnchorId,
  countDocHeadings,
  getBlockLabel,
  getRichTextDoc,
} from '../model/blocks';
import type { LessonContent, LessonContentBlock } from '../model/types';

const OUTLINE_LABEL_MAX = 48;

const TIPS: { icon: LessonIconName; text: ReactNode }[] = [
  {
    icon: 'plus',
    text: (
      <>
        Type <kbd>/</kbd> in a text block to add anything. Keep typing to search.
      </>
    ),
  },
  { icon: 'grip', text: 'Drag a block by its handle, or use the arrows, to move it.' },
  { icon: 'duplicate', text: 'Duplicate places a copy right below the block.' },
  { icon: 'trash', text: 'Removing a block keeps its file in the Asset Library.' },
];

function nodeText(node: JSONContent): string {
  return (node.text ?? '') + (node.content ?? []).map(nodeText).join(' ');
}

function textLabel(block: LessonContentBlock): string {
  const doc = getRichTextDoc(block);
  const heading = doc.content?.find((node) => node.type === 'heading' && nodeText(node).trim());
  const text = nodeText(heading ?? doc)
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.slice(0, OUTLINE_LABEL_MAX) : 'Empty text';
}

function outlineLabel(block: LessonContentBlock, assets: LessonContent['assets']): string {
  switch (block.type) {
    case 'RICH_TEXT':
      return textLabel(block);
    case 'ACCORDION': {
      const title = typeof block.content.title === 'string' ? block.content.title.trim() : '';
      const hint = block.content.variant === 'hint';
      return title || (hint ? 'Untitled hint' : 'Untitled accordion');
    }
    case 'IMAGE':
    case 'VIDEO': {
      const caption = typeof block.content.caption === 'string' ? block.content.caption.trim() : '';
      return caption || (block.assetId ? getBlockLabel(block.type) : 'No file chosen');
    }
    case 'PDF':
      if (!block.assetId) return 'No PDF chosen';
      return Object.hasOwn(assets, block.assetId) ? assets[block.assetId].title : 'PDF';
    default:
      return getBlockLabel(block.type);
  }
}

export function LessonEditorSidebar({
  blocks,
  assets,
  selectedId,
  invalidAnchorIds,
  onSelect,
}: {
  blocks: LessonContentBlock[];
  assets: LessonContent['assets'];
  selectedId: string | null;
  /** Top-level blocks that hold something blocking the save. */
  invalidAnchorIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
}) {
  const headingCount = useMemo(() => countDocHeadings(blocks), [blocks]);

  const hasContents = headingCount >= MIN_CONTENTS_HEADINGS;

  return (
    <aside className="le-side" aria-label="Lesson overview">
      <section className="le-cd le-cd-outline">
        <header>
          <h2>Outline</h2>
          {blocks.length > 0 && <span className="le-mt">{plural(blocks.length, 'block')}</span>}
        </header>
        {blocks.length ? (
          <nav aria-label="Block outline" className="scrollbar-subtle">
            <ol className="le-ol">
              {blocks.map((block) => (
                <li key={block.id}>
                  <a
                    href={`#${blockAnchorId(block.id)}`}
                    aria-current={selectedId === block.id ? 'location' : undefined}
                    // A plain hash link would add a history entry the router does not know about.
                    onClick={(event) => {
                      event.preventDefault();
                      onSelect(block.id);
                      const target = document.getElementById(blockAnchorId(block.id));
                      if (target) scrollToElement(target);
                    }}
                  >
                    <span className="le-tp" data-tone={block.type} aria-hidden="true">
                      <LessonIcon name={BLOCK_META[block.type]?.icon ?? 'text'} />
                    </span>
                    <span className="le-ol-name">{outlineLabel(block, assets)}</span>
                    {invalidAnchorIds.has(block.id) && <LessonIcon name="warning" />}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <p className="le-mt m-0">Blocks you add will be listed here.</p>
        )}
        <div className="le-toc" data-on={hasContents}>
          <LessonIcon name={hasContents ? 'check' : 'contents'} />
          <p>
            <b>{hasContents ? 'Contents list is on' : 'No contents list yet'}</b>
            {hasContents
              ? `Students see it at the top, built from ${plural(headingCount, 'heading')}.`
              : `Shows from ${String(MIN_CONTENTS_HEADINGS)} headings, ${String(headingCount)} so far.`}
          </p>
        </div>
      </section>
      <section className="le-cd">
        <h2>Tips</h2>
        <ul className="le-tips">
          {TIPS.map(({ icon, text }) => (
            <li key={icon}>
              <LessonIcon name={icon} />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
