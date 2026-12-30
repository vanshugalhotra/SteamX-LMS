import { pickColorById } from '@/lib/pick-color-by-id';
import type { School } from '../model/types';

export interface SchoolPalette {
  /** Background of the cover and of the icons below it. */
  tint: string;
  hill: string;
  ground: string;
  roof: string;
  window: string;
  tree: string;
  flag: string;
}

const PALETTES: SchoolPalette[] = [
  {
    tint: 'bg-teal-100',
    hill: 'fill-teal-200',
    ground: 'fill-teal-300',
    roof: 'fill-teal-500',
    window: 'fill-teal-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
  {
    tint: 'bg-coral-100',
    hill: 'fill-coral-200',
    ground: 'fill-coral-300',
    roof: 'fill-coral-500',
    window: 'fill-coral-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
  {
    tint: 'bg-yellow-100',
    hill: 'fill-yellow-200',
    ground: 'fill-yellow-300',
    roof: 'fill-yellow-500',
    window: 'fill-yellow-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
  {
    tint: 'bg-magenta-100',
    hill: 'fill-magenta-200',
    ground: 'fill-magenta-300',
    roof: 'fill-magenta-500',
    window: 'fill-magenta-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
  {
    tint: 'bg-blue-100',
    hill: 'fill-blue-200',
    ground: 'fill-blue-300',
    roof: 'fill-blue-500',
    window: 'fill-blue-200',
    tree: 'fill-teal-400',
    flag: 'fill-yellow-500',
  },
  {
    tint: 'bg-purple-100',
    hill: 'fill-purple-200',
    ground: 'fill-purple-300',
    roof: 'fill-purple-500',
    window: 'fill-purple-200',
    tree: 'fill-teal-400',
    flag: 'fill-yellow-500',
  },
  {
    tint: 'bg-red-100',
    hill: 'fill-red-200',
    ground: 'fill-red-300',
    roof: 'fill-red-500',
    window: 'fill-red-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
  {
    tint: 'bg-green-100',
    hill: 'fill-green-200',
    ground: 'fill-green-300',
    roof: 'fill-green-500',
    window: 'fill-green-200',
    tree: 'fill-teal-400',
    flag: 'fill-primary',
  },
];

const INACTIVE: SchoolPalette = {
  tint: 'bg-neutral-100',
  hill: 'fill-neutral-200',
  ground: 'fill-neutral-300',
  roof: 'fill-neutral-400',
  window: 'fill-neutral-200',
  tree: 'fill-neutral-300',
  flag: 'fill-neutral-400',
};

/** For a school that has no id yet, so its own colour is not known. */
export const NEW_SCHOOL_PALETTE = PALETTES[0];

/** The colour only tells schools apart. Grey is the exception: it means the school is inactive. */
export function schoolPalette({ id, status }: Pick<School, 'id' | 'status'>): SchoolPalette {
  return status === 'ACTIVE' ? pickColorById(PALETTES, id) : INACTIVE;
}
