import { cn } from '@/lib/utils';

// Category tints, not status colours: the colour only helps tell people apart.
const COLORS = [
  'bg-teal-100 text-teal-900',
  'bg-coral-100 text-coral-900',
  'bg-yellow-200 text-yellow-900',
  'bg-magenta-100 text-magenta-900',
] as const;

const SIZES = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' } as const;

function colorFor(text: string) {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

export function AvatarInitial({
  name,
  seed = name,
  size = 'md',
  className,
}: {
  name: string;
  seed?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold',
        SIZES[size],
        colorFor(seed),
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
