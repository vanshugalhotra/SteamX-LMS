import { pickColorById } from '@/lib/pick-color-by-id';

export interface AvatarTone {
  avatar: string;
  /** Background of a preview cover and of the icons below it. */
  tint: string;
  hill: string;
  ground: string;
  solid: string;
  /** Strong background with readable text, for course covers and dots. */
  accent: string;
}

// Category tints, not status colours: the colour only helps tell records apart.
const TONES: AvatarTone[] = [
  {
    avatar: 'bg-teal-100 text-teal-900',
    tint: 'bg-teal-100',
    hill: 'fill-teal-200',
    ground: 'fill-teal-300',
    solid: 'fill-teal-500',
    accent: 'bg-teal-500 text-neutral-900',
  },
  {
    avatar: 'bg-coral-100 text-coral-900',
    tint: 'bg-coral-100',
    hill: 'fill-coral-200',
    ground: 'fill-coral-300',
    solid: 'fill-coral-500',
    accent: 'bg-coral-500 text-neutral-900',
  },
  {
    avatar: 'bg-yellow-200 text-yellow-900',
    tint: 'bg-yellow-100',
    hill: 'fill-yellow-200',
    ground: 'fill-yellow-300',
    solid: 'fill-yellow-500',
    accent: 'bg-yellow-500 text-neutral-900',
  },
  {
    avatar: 'bg-magenta-100 text-magenta-900',
    tint: 'bg-magenta-100',
    hill: 'fill-magenta-200',
    ground: 'fill-magenta-300',
    solid: 'fill-magenta-500',
    accent: 'bg-magenta-500 text-neutral-900',
  },
];

/** Grey, for the cover of an inactive record. */
export const INACTIVE_TONE: AvatarTone = {
  avatar: 'bg-neutral-200 text-neutral-700',
  tint: 'bg-neutral-100',
  hill: 'fill-neutral-200',
  ground: 'fill-neutral-300',
  solid: 'fill-neutral-400',
  accent: 'bg-neutral-300 text-neutral-900',
};

/** The same record gets the same colour in lists, avatars and previews. */
export function avatarTone(id: string): AvatarTone {
  return pickColorById(TONES, id);
}
