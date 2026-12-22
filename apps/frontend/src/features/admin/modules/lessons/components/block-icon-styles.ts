import type { AddableBlock } from '../model/blocks';

export const BLOCK_ICON_BACKGROUNDS: Record<AddableBlock['type'], string> = {
  RICH_TEXT: 'bg-transparent',
  ACCORDION: 'bg-teal-200',
  IMAGE: 'bg-coral-200',
  VIDEO: 'bg-magenta-200',
  PDF: 'bg-yellow-200',
  TWO_COLUMN: 'bg-transparent',
};
