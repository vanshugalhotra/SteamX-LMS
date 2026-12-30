import { pickColorById } from '@/lib/pick-color-by-id';
import type { Asset } from '../model/types';

export interface AssetPalette {
  sky: string;
  hill: string;
  /** Main colour of the picture and of the ground. */
  solid: string;
}

const PALETTES: AssetPalette[] = [
  { sky: 'bg-teal-200', hill: 'fill-teal-300', solid: 'fill-teal-500' },
  { sky: 'bg-coral-200', hill: 'fill-coral-300', solid: 'fill-coral-500' },
  { sky: 'bg-yellow-200', hill: 'fill-yellow-300', solid: 'fill-yellow-500' },
  { sky: 'bg-magenta-200', hill: 'fill-magenta-300', solid: 'fill-magenta-500' },
  { sky: 'bg-blue-200', hill: 'fill-blue-300', solid: 'fill-blue-500' },
  { sky: 'bg-purple-200', hill: 'fill-purple-300', solid: 'fill-purple-500' },
  { sky: 'bg-red-200', hill: 'fill-red-300', solid: 'fill-red-500' },
  { sky: 'bg-green-200', hill: 'fill-green-300', solid: 'fill-green-500' },
];

const ARCHIVED: AssetPalette = {
  sky: 'bg-neutral-200',
  hill: 'fill-neutral-300',
  solid: 'fill-neutral-400',
};

/**
 * The colour only tells assets apart; the picture on the cover shows the type. Grey is the
 * exception: it means the asset is archived.
 */
export function assetPalette({ id, status }: Pick<Asset, 'id' | 'status'>): AssetPalette {
  return status === 'ACTIVE' ? pickColorById(PALETTES, id) : ARCHIVED;
}
