export const MEDIA_SIZES = ['small', 'medium', 'full'] as const;
export const COLUMN_GAPS = ['none', 'small', 'medium', 'large'] as const;
export const COLUMN_SPLITS = ['50-50', '33-67', '67-33'] as const;
export const ACCORDION_VARIANTS = ['default', 'hint'] as const;
/** Missing means 'viewer', the look PDFs had before the option existed. */
export const PDF_DISPLAYS = ['card', 'viewer'] as const;

export const TEXT_COLORS = ['gray', 'red', 'orange', 'green', 'blue'] as const;
export const HIGHLIGHT_COLORS = ['yellow', 'green', 'pink'] as const;
export const CALLOUT_VARIANTS = ['note', 'tip', 'warning', 'objective'] as const;

/** The rich-text document inside an accordion block's `body`. */
export function getAccordionBody(content: Record<string, unknown>): unknown {
  const body = content.body;
  return typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
}
