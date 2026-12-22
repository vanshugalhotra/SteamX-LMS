// Allowed display options for block content. All are optional; a missing option keeps the
// original look, so lessons saved before an option existed need no backfill.
export const MEDIA_SIZES = ['small', 'medium', 'full'] as const;
export const COLUMN_GAPS = ['none', 'small', 'medium', 'large'] as const;
export const COLUMN_SPLITS = ['50-50', '33-67', '67-33'] as const;
export const ACCORDION_VARIANTS = ['default', 'hint'] as const;
/** How a PDF shows to students: a compact card that opens the viewer, or the viewer inline. */
export const PDF_DISPLAYS = ['card', 'viewer'] as const;
