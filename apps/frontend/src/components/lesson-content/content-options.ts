export const MEDIA_SIZES = ['small', 'medium', 'full'] as const;
export const COLUMN_GAPS = ['none', 'small', 'medium', 'large'] as const;
export const COLUMN_SPLITS = ['50-50', '33-67', '67-33'] as const;
export const ACCORDION_VARIANTS = ['default', 'hint'] as const;

export const TEXT_COLORS = ['gray', 'red', 'orange', 'green', 'blue'] as const;
export const HIGHLIGHT_COLORS = ['yellow', 'green', 'pink'] as const;
export const CALLOUT_VARIANTS = ['note', 'tip', 'warning', 'objective'] as const;

// Class maps live next to the option lists so the editor and the student view stay identical.
export const COLUMN_GAP_CLASS: Record<(typeof COLUMN_GAPS)[number], string> = {
  none: 'gap-0',
  small: 'gap-2',
  medium: 'gap-4',
  large: 'gap-8',
};
export const COLUMN_SPLIT_CLASS: Record<(typeof COLUMN_SPLITS)[number], string> = {
  '50-50': 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]',
  '33-67': 'md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]',
  '67-33': 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
};

/** The rich-text document inside an accordion block's `body`. */
export function getAccordionBody(content: Record<string, unknown>): unknown {
  const body = content.body;
  return typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
}
