/** Shared assignment blueprint defaults and server-owned limits. */
export const ASSIGNMENT_ITEM_TYPE = {
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  TEXT: 'TEXT',
  FILE_UPLOAD: 'FILE_UPLOAD',
} as const;

export const FILE_UPLOAD_TYPE = {
  PDF: 'PDF',
  IMAGE: 'IMAGE',
  PRESENTATION: 'PRESENTATION',
} as const;

export const RUBRIC_SIZE = 4;

/**
 * Plain-text rule shared by blueprint text and student answers: text is rejected when this matches.
 * [^<>]* stops at the next '<', so the scan stays linear on unclosed tags (no backtracking blow-up).
 */
export const HTML_TAG_PATTERN = /<\/?[a-z][^<>]*>/i;

export const DEFAULT_RUBRIC = [
  { name: 'Knowledge', description: null },
  { name: 'Thinking', description: null },
  { name: 'Application', description: null },
  { name: 'Communication', description: null },
] as const;

export const ASSIGNMENT_LIMITS = {
  titleMaxLength: 200,
  descriptionMaxLength: 2000,
  maxItems: 50,
  promptMaxLength: 5000,
  options: {
    min: 2,
    max: 6,
    textMaxLength: 500,
  },
  rubric: {
    nameMaxLength: 60,
    descriptionMaxLength: 500,
  },
  text: {
    maxLength: 20000,
  },
  feedbackMaxLength: 5000,
  fileUpload: {
    minFiles: 1,
    maxFiles: 5,
    minSizeMb: 1,
    maxSizeMb: 25,
    allowedTypes: Object.values(FILE_UPLOAD_TYPE),
  },
} as const;
