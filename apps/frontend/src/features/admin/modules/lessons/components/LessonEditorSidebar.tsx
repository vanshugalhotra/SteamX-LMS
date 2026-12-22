// Editor side panel: block outline, student-view summary and short how-to notes.
import { useMemo, type CSSProperties } from 'react';
import type { JSONContent } from '@tiptap/react';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import { MIN_CONTENTS_HEADINGS } from '@/components/lesson-content/LessonContentView';
import { scrollToElement } from '@/lib/scroll';
import { blockAnchorId, countDocHeadings, getBlockLabel, getRichTextDoc } from '../model/blocks';
import type { LessonContent, LessonContentBlock } from '../model/types';

const OUTLINE_LABEL_MAX = 48;

const OUTLINE_TONE: Partial<Record<LessonContentBlock['type'], string>> = {
  ACCORDION: 'var(--lx-t5)',
  IMAGE: 'var(--lx-c5)',
  VIDEO: 'var(--lx-m5)',
  PDF: 'var(--lx-y5)',
};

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
  onPreview,
}: {
  blocks: LessonContentBlock[];
  assets: LessonContent['assets'];
  selectedId: string | null;
  /** Top-level blocks that hold something blocking the save. */
  invalidAnchorIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onPreview: () => void;
}) {
  const headingCount = useMemo(() => countDocHeadings(blocks), [blocks]);

  return (
    <aside>
      <section className="le-cd">
        <h2>Outline</h2>
        {blocks.length ? (
          <nav aria-label="Block outline">
            <ol className="le-ol">
              {blocks.map((block) => (
                <li key={block.id}>
                  <a
                    href={`#${blockAnchorId(block.id)}`}
                    aria-current={selectedId === block.id ? 'location' : undefined}
                    style={
                      OUTLINE_TONE[block.type]
                        ? ({ '--k': OUTLINE_TONE[block.type] } as CSSProperties)
                        : undefined
                    }
                    // A plain hash link would add a history entry the router does not know about.
                    onClick={(event) => {
                      event.preventDefault();
                      onSelect(block.id);
                      const target = document.getElementById(blockAnchorId(block.id));
                      if (target) scrollToElement(target);
                    }}
                  >
                    <i aria-hidden="true" />
                    <span>{outlineLabel(block, assets)}</span>
                    {invalidAnchorIds.has(block.id) && <LessonIcon name="warning" />}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <p className="le-mt m-0">Blocks you add will be listed here.</p>
        )}
      </section>
      <section className="le-cd">
        <h2>Student view</h2>
        <p className="le-mt m-0">
          A table of contents is built from the lesson’s headings and shown automatically when there
          are {String(MIN_CONTENTS_HEADINGS)} or more.{' '}
          <b className="font-semibold text-[var(--lx-ink)]">
            This lesson has {String(headingCount)} {headingCount === 1 ? 'heading' : 'headings'}
            {headingCount < MIN_CONTENTS_HEADINGS ? ', so no contents list yet.' : '.'}
          </b>
        </p>
        <button type="button" className="lx-btn lx-btn-gh mt-2.5 w-full" onClick={onPreview}>
          <LessonIcon name="eye" />
          Preview as student
        </button>
      </section>
      <section className="le-cd">
        <h2>Quick insert</h2>
        <p className="le-mt m-0">
          Type <kbd>/</kbd> at the start of a line, or after a space, to insert any block or
          element. Keep typing to search.
        </p>
      </section>
      <section className="le-cd">
        <h2>Move, duplicate, remove</h2>
        <p className="le-mt m-0">
          Drag the handle or use the arrows to reorder. Duplicate places a copy right below the
          block. Removing a block takes it out of this lesson only. The file stays in the Asset
          Library.
        </p>
      </section>
    </aside>
  );
}
