import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { Button } from '@/components/ui/button';
import { scrollToElement } from '@/lib/scroll';
import { Eye } from 'lucide-react';
import { countDocHeadings, getBlockLabel, getRichTextDoc } from '../model/blocks';
import type { LessonContent, LessonContentBlock } from '../model/types';
import type { LessonEditorView } from './LessonEditorHeader';

function nodeText(node: JSONContent): string {
  return (node.text ?? '') + (node.content ?? []).map(nodeText).join('');
}

function firstHeading(block: LessonContentBlock): string {
  if (block.type !== 'RICH_TEXT') return '';
  const doc = getRichTextDoc(block);
  const heading = doc.content?.find((node) => node.type === 'heading');
  return heading ? nodeText(heading).trim() : '';
}

function getOutlineLabel(
  block: LessonContentBlock,
  assets: Partial<LessonContent['assets']>,
): string {
  if (block.type === 'RICH_TEXT') return firstHeading(block) || getBlockLabel(block.type);
  if (block.type === 'ACCORDION' && typeof block.content.title === 'string') {
    return block.content.title.trim() || getBlockLabel(block.type);
  }
  if (block.assetId) return assets[block.assetId]?.title ?? getBlockLabel(block.type);
  return getBlockLabel(block.type);
}

function getOutlineDotClass(type: LessonContentBlock['type']): string {
  switch (type) {
    case 'ACCORDION':
      return 'bg-brand-secondary';
    case 'IMAGE':
      return 'bg-brand-primary';
    case 'VIDEO':
      return 'bg-brand-tertiary';
    case 'PDF':
      return 'bg-brand-accent';
    case 'TWO_COLUMN':
      return 'bg-gray-400';
    default:
      return 'bg-brand-navy/60';
  }
}

export function LessonEditorSidebar({
  blocks,
  assets,
  onViewChange,
}: {
  blocks: LessonContentBlock[];
  assets: LessonContent['assets'];
  onViewChange: (view: LessonEditorView) => void;
}) {
  const headingCount = useMemo(() => countDocHeadings(blocks), [blocks]);
  const [activeBlockId, setActiveBlockId] = useState(blocks.at(0)?.id ?? '');
  const blockIdsKey = blocks.map((block) => block.id).join('\u0000');
  const blockIds = useMemo(() => (blockIdsKey ? blockIdsKey.split('\u0000') : []), [blockIdsKey]);
  const activeOutlineId = blockIds.includes(activeBlockId) ? activeBlockId : (blockIds.at(0) ?? '');

  useEffect(() => {
    if (!blockIds.length || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((first, second) => first.boundingClientRect.top - second.boundingClientRect.top)
          .at(0);
        if (visible?.target instanceof HTMLElement) {
          setActiveBlockId(visible.target.id.replace(/^lesson-block-/, ''));
        }
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: [0, 0.1] },
    );
    blockIds.forEach((id) => {
      const element = document.getElementById(`lesson-block-${id}`);
      if (element) observer.observe(element);
    });
    return () => {
      observer.disconnect();
    };
  }, [blockIds]);

  return (
    <aside className="space-y-4 xl:sticky xl:top-28">
      <section className="rounded-3xl bg-brand-side p-5">
        <h2 className="mb-3 text-sm font-bold">Outline</h2>
        {blocks.length ? (
          <nav aria-label="Block outline">
            <ol className="space-y-1">
              {blocks.map((block) => {
                const active = activeOutlineId === block.id;
                return (
                  <li key={block.id}>
                    <a
                      href={`#lesson-block-${block.id}`}
                      aria-current={active ? 'location' : undefined}
                      // A plain hash link would add a history entry the router does not know about.
                      onClick={(event) => {
                        event.preventDefault();
                        const target = document.getElementById(`lesson-block-${block.id}`);
                        if (!target) return;
                        scrollToElement(target);
                        setActiveBlockId(block.id);
                      }}
                      className={`flex min-w-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring ${
                        active
                          ? 'bg-white font-semibold text-brand-navy shadow-sm'
                          : 'text-gray-600'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-2.5 shrink-0 rounded-full ${getOutlineDotClass(block.type)}`}
                      ></span>
                      <span className="min-w-0 truncate">{getOutlineLabel(block, assets)}</span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : (
          <p className="text-xs leading-5 text-gray-600">Blocks you add will appear here.</p>
        )}
      </section>
      <section className="rounded-3xl bg-brand-side p-5">
        <h2 className="text-sm font-bold">Student view</h2>
        <p className="mt-1 text-xs leading-5 text-gray-600">
          A table of contents is built from the lesson’s headings and shown automatically when there
          are 3 or more.{' '}
          <strong className="font-semibold text-brand-navy">
            This lesson has {String(headingCount)} {headingCount === 1 ? 'heading' : 'headings'}.
          </strong>
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full font-semibold"
          onClick={() => {
            onViewChange('preview');
          }}
        >
          <Eye className="size-4" aria-hidden="true" />
          Preview as student
        </Button>
      </section>
      <section className="rounded-3xl bg-brand-side p-5">
        <h2 className="text-sm font-bold">Quick insert</h2>
        <p className="mt-1 text-xs leading-5 text-gray-600">
          Type{' '}
          <kbd className="rounded border border-brand-line bg-white px-1.5 font-mono text-[11px]">
            /
          </kbd>{' '}
          at the start of a line, or after a space, to insert any block or element. Keep typing to
          search.
        </p>
      </section>
      <section className="rounded-3xl bg-brand-side p-5">
        <h2 className="text-sm font-bold">Move, duplicate, remove</h2>
        <p className="mt-1 text-xs leading-5 text-gray-600">
          Drag a block or use the arrows to reorder. Duplicate adds a copy below. Remove can be
          undone briefly; it only removes the lesson reference, not the asset.
        </p>
      </section>
    </aside>
  );
}
