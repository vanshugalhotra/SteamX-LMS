import { pickBySeed } from '@/lib/pick-by-seed';

export interface AvatarTone {
  avatar: string;
  /** Background of a preview cover and of the icons below it. */
  tint: string;
  hill: string;
  ground: string;
  solid: string;
}

// Category tints, not status colours: the colour only helps tell records apart.
const TONES: AvatarTone[] = [
  {
    avatar: 'bg-teal-100 text-teal-900',
    tint: 'bg-teal-100',
    hill: 'fill-teal-200',
    ground: 'fill-teal-300',
    solid: 'fill-teal-500',
  },
  {
    avatar: 'bg-coral-100 text-coral-900',
    tint: 'bg-coral-100',
    hill: 'fill-coral-200',
    ground: 'fill-coral-300',
    solid: 'fill-coral-500',
  },
  {
    avatar: 'bg-yellow-200 text-yellow-900',
    tint: 'bg-yellow-100',
    hill: 'fill-yellow-200',
    ground: 'fill-yellow-300',
    solid: 'fill-yellow-500',
  },
  {
    avatar: 'bg-magenta-100 text-magenta-900',
    tint: 'bg-magenta-100',
    hill: 'fill-magenta-200',
    ground: 'fill-magenta-300',
    solid: 'fill-magenta-500',
  },
];

/** Grey, for the cover of an inactive record. */
export const INACTIVE_TONE: AvatarTone = {
  avatar: 'bg-neutral-200 text-neutral-700',
  tint: 'bg-neutral-100',
  hill: 'fill-neutral-200',
  ground: 'fill-neutral-300',
  solid: 'fill-neutral-400',
};

/** The same record gets the same colour in lists, avatars and previews. */
export function avatarTone(seed: string): AvatarTone {
  return pickBySeed(TONES, seed);
}
