import { MAX_TITLE } from '../validation/limits.js';
import { normalizeRichText } from '../rich-text/tiptap-normalizer.js';
import type { BlockDefinition } from '../validation/types.js';
import {
  addIssue,
  checkNoNulCharacter,
  optionalChoice,
  recordContent,
  rejectUnknownFields,
} from '../validation/helpers.js';
import { ACCORDION_VARIANTS } from './display-options.js';

export const accordionDefinition: BlockDefinition = {
  allowedInColumn: true,
  validateContent: (input, path, issues) => {
    const source = recordContent(input, path, issues);
    rejectUnknownFields(source, ['title', 'body', 'variant'], path, issues);
    let title = '';
    if (typeof source.title !== 'string') {
      addIssue(issues, `${path}.title`, 'INVALID_CONTENT', 'Accordion title is required.');
    } else if (checkNoNulCharacter(source.title, `${path}.title`, issues)) {
      title = source.title.trim();
      if (!title || title.length > MAX_TITLE) {
        addIssue(
          issues,
          `${path}.title`,
          title ? 'TOO_LONG' : 'INVALID_CONTENT',
          `Accordion title must contain 1 to ${MAX_TITLE} characters.`,
        );
      }
    }
    const body = normalizeRichText(source.body, `${path}.body`, issues);
    const variant = optionalChoice(source.variant, `${path}.variant`, ACCORDION_VARIANTS, issues);
    return variant === undefined ? { title, body } : { title, body, variant };
  },
};
