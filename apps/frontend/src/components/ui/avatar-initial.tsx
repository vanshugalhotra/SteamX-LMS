import { cn } from '@/lib/utils';
import { avatarTone } from './avatar-tones';

const SIZES = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' } as const;

export function AvatarInitial({
  name,
  initials = name.trim().charAt(0).toUpperCase(),
  colorId = name,
  size = 'md',
  className,
}: {
  name: string;
  /** Up to three characters, when the first letter says too little, e.g. "8A" for a class. */
  initials?: string;
  /** Id of the record, so its colour is the same on every page. */
  colorId?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold',
        SIZES[size],
        avatarTone(colorId).avatar,
        className,
      )}
    >
      {initials}
    </span>
  );
}
