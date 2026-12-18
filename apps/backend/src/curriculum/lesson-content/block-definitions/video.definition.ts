import { AssetType } from '../../../generated/prisma/enums.js';
import { MAX_ALT_OR_CAPTION } from '../validation/limits.js';
import type { BlockDefinition } from '../validation/types.js';
import {
  optionalChoice,
  optionalText,
  recordContent,
  rejectUnknownFields,
} from '../validation/helpers.js';
import { MEDIA_SIZES } from './display-options.js';

export const videoDefinition: BlockDefinition = {
  assetType: AssetType.VIDEO,
  allowedInColumn: true,
  validateContent: (input, path, issues) => {
    const source = recordContent(input, path, issues);
    rejectUnknownFields(source, ['caption', 'size'], path, issues);
    const result: Record<string, unknown> = {};
    if (source.caption !== undefined) {
      const caption = optionalText(source.caption, `${path}.caption`, MAX_ALT_OR_CAPTION, issues);
      if (caption !== undefined) result.caption = caption;
    }
    const size = optionalChoice(source.size, `${path}.size`, MEDIA_SIZES, issues);
    if (size !== undefined) result.size = size;
    return result;
  },
};
