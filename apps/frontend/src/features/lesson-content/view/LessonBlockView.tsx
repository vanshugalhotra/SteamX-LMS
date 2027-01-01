import type { CSSProperties } from 'react';
import {
  COLUMN_GAP_PX,
  COLUMN_GAPS,
  COLUMN_SPLIT_TRACKS,
  COLUMN_SPLITS,
  getAccordionBody,
} from '../content-options';
import { AccordionView } from './AccordionView';
import { AssetBlockView } from './AssetBlockView';
import {
  getOption,
  getString,
  type LessonAsset,
  type LessonBlock,
  type LessonReference,
  type UseAssetUrl,
} from './lesson-block';
import { RichTextView } from './RichTextView';

export function LessonBlockView({
  block,
  assets,
  useAssetUrl,
  lessonReference,
  headingIdsByBlock,
}: {
  block: LessonBlock;
  assets: Record<string, LessonAsset | undefined>;
  useAssetUrl: UseAssetUrl;
  lessonReference?: LessonReference;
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
