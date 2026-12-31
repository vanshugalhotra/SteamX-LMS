import { cn } from '@/lib/utils';
import { levelTone } from '../model/level-tone';

/** A grade level in the colour of its band, e.g. "4-". */
export function LevelChip({ level, className }: { level: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-grid h-6 min-w-8 place-items-center rounded-sm px-1.5 text-sm font-semibold text-neutral-900',
        levelTone(level),
        className,
      )}
    >
      {level}
    </span>
  );
}
