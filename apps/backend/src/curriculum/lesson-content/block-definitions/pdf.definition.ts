import { AssetType } from '../../../generated/prisma/enums.js';
import { MAX_ALT_OR_CAPTION } from '../validation/limits.js';
import type { BlockDefinition } from '../validation/types.js';
import {
  optionalChoice,
  optionalText,
  recordContent,
  rejectUnknownFields,
} from '../validation/helpers.js';
import { PDF_DISPLAYS } from './display-options.js';

export const pdfDefinition: BlockDefinition = {
  assetType: AssetType.PDF,
  allowedInColumn: true,
  validateContent: (input, path, issues) => {
    const source = recordContent(input, path, issues);
    rejectUnknownFields(source, ['caption', 'display'], path, issues);
    const result: Record<string, unknown> = {};
    if (source.caption !== undefined) {
      const caption = optionalText(source.caption, `${path}.caption`, MAX_ALT_OR_CAPTION, issues);
      if (caption !== undefined) result.caption = caption;
    }
    const display = optionalChoice(source.display, `${path}.display`, PDF_DISPLAYS, issues);
    if (display !== undefined) result.display = display;
    return result;
  },
};
