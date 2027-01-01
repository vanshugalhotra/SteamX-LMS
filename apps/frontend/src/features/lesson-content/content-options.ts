export const MEDIA_SIZES = ['small', 'medium', 'full'] as const;
export const COLUMN_GAPS = ['none', 'small', 'medium', 'large'] as const;
export const COLUMN_SPLITS = ['50-50', '33-67', '67-33'] as const;
export const COLUMN_GAP_PX: Record<(typeof COLUMN_GAPS)[number], string> = {
  none: '0px',
  small: '8px',
  medium: '16px',
  large: '32px',
};
export const COLUMN_SPLIT_TRACKS: Record<(typeof COLUMN_SPLITS)[number], string> = {
  '50-50': 'minmax(0,1fr) minmax(0,1fr)',
  '33-67': 'minmax(0,1fr) minmax(0,2fr)',
  '67-33': 'minmax(0,2fr) minmax(0,1fr)',
};
export const ACCORDION_VARIANTS = ['default', 'hint'] as const;
/** Missing means 'viewer', the look PDFs had before the option existed. */
export const PDF_DISPLAYS = ['card', 'viewer'] as const;

/** Longer link addresses are rejected by the backend. */
export const MAX_LINK_LENGTH = 2000;

export const CALLOUT_VARIANTS = ['note', 'tip', 'warning', 'objective'] as const;

/** The rich-text document inside an accordion block's `body`. */
export function getAccordionBody(content: Record<string, unknown>): unknown {
  const body = content.body;
  return typeof body === 'object' && body !== null && 'doc' in body ? body.doc : undefined;
}
