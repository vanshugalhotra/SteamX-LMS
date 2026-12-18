import type { BlockDefinition } from '../validation/types.js';
import { optionalChoice, recordContent, rejectUnknownFields } from '../validation/helpers.js';
import { COLUMN_GAPS, COLUMN_SPLITS } from './display-options.js';

export const twoColumnDefinition: BlockDefinition = {
  allowedInColumn: false,
  validateContent: (input, path, issues) => {
    const source = recordContent(input, path, issues);
    rejectUnknownFields(source, ['gap', 'split'], path, issues);
    const result: Record<string, unknown> = {};
    const gap = optionalChoice(source.gap, `${path}.gap`, COLUMN_GAPS, issues);
    if (gap !== undefined) result.gap = gap;
    const split = optionalChoice(source.split, `${path}.split`, COLUMN_SPLITS, issues);
    if (split !== undefined) result.split = split;
    return result;
  },
};
