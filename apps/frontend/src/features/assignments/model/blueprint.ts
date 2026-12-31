import type {
  AssignmentAllowedFileType,
  AssignmentBlueprintItem,
  AssignmentRubricCategory,
} from './types';

/** The two sizes of a written answer. A paragraph uses the longest answer the API allows. */
export const SHORT_ANSWER_LENGTH = 500;
const PARAGRAPH_LENGTH = 20_000;

export type ClientBlueprintItem = AssignmentBlueprintItem & { clientId: string };

export function temporaryBlueprintId() {
  return `item-${crypto.randomUUID()}`;
}

/** The element of a question in the editor, to scroll to it. */
export const questionAnchorId = (clientId: string) => `question-${clientId}`;

export function normalizeRubric(rubric: unknown): AssignmentRubricCategory[] | null {
  if (!Array.isArray(rubric) || rubric.length !== 4) return null;
  const categories = rubric.flatMap((category): AssignmentRubricCategory[] => {
    if (!category || typeof category !== 'object') return [];
    const value = category as Record<string, unknown>;
    return [
      {
        name: typeof value.name === 'string' ? value.name : '',
        description: typeof value.description === 'string' ? value.description : null,
      },
    ];
  });
  return categories.length === 4 ? categories : null;
}

export function normalizeBlueprintItems(items: unknown[] = []): ClientBlueprintItem[] {
  const normalized: ClientBlueprintItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    if (value.type === 'SINGLE_CHOICE') {
      const options = Array.isArray(value.options)
        ? value.options.flatMap((option): { text: string; isCorrect: boolean }[] => {
            if (!option || typeof option !== 'object') return [];
            const data = option as Record<string, unknown>;
            return [
              {
                text: typeof data.text === 'string' ? data.text : '',
                isCorrect: Boolean(data.isCorrect),
              },
            ];
          })
        : [];
      normalized.push({
        clientId: temporaryBlueprintId(),
        type: 'SINGLE_CHOICE',
        prompt: typeof value.prompt === 'string' ? value.prompt : '',
        options,
      });
    } else if (value.type === 'TEXT') {
      const config =
        value.config && typeof value.config === 'object'
          ? (value.config as Record<string, unknown>)
          : {};
      normalized.push({
        clientId: temporaryBlueprintId(),
        type: 'TEXT',
        prompt: typeof value.prompt === 'string' ? value.prompt : '',
        config: {
          maxLength:
            typeof config.maxLength === 'number' && config.maxLength <= SHORT_ANSWER_LENGTH
              ? SHORT_ANSWER_LENGTH
              : PARAGRAPH_LENGTH,
        },
      });
    } else if (value.type === 'FILE_UPLOAD') {
      const config =
        value.config && typeof value.config === 'object'
          ? (value.config as Record<string, unknown>)
          : {};
      normalized.push({
        clientId: temporaryBlueprintId(),
        type: 'FILE_UPLOAD',
        prompt: typeof value.prompt === 'string' ? value.prompt : '',
        config: {
          maxFiles: typeof config.maxFiles === 'number' ? config.maxFiles : 1,
          maxSizeMb: typeof config.maxSizeMb === 'number' ? config.maxSizeMb : 1,
          allowedTypes: Array.isArray(config.allowedTypes)
            ? config.allowedTypes.filter(
                (type): type is AssignmentAllowedFileType =>
                  type === 'PDF' || type === 'IMAGE' || type === 'PPTX',
              )
            : [],
        },
      });
    }
  }
  return normalized;
}
