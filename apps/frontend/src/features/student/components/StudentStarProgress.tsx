/** Course progress as a bar with stars on it, for the teal course banner. A star turns gold when the bar reaches it. */
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getOutlineProgress, getProgressPercentage } from '../model/course-progress';
import type { StudentLearningModule } from '../model/types';

/** More stars than this would touch each other on a phone. */
const MAX_STARS = 10;

/** After how many lessons each star comes: every lesson, or every module in a long course. */
function getStarPositions(modules: StudentLearningModule[], total: number) {
  if (total <= MAX_STARS) return Array.from({ length: total }, (_, index) => index + 1);
  const gap = total / MAX_STARS;
  const positions: number[] = [];
  let count = 0;
  for (const module of modules) {
    count += module.lessons.length;
    // Skip a star that would sit on the one before it or on the last one.
    if (count - (positions.at(-1) ?? 0) >= gap && total - count >= gap) positions.push(count);
  }
  return [...positions, total];
}

export function StudentStarProgress({
  title,
  modules,
}: {
  title: string;
  modules: StudentLearningModule[];
}) {
  const { lessons, completed } = getOutlineProgress(modules);
  const total = lessons.length;

  return (
    <div
      role="progressbar"
      aria-label={`${title} progress`}
      aria-valuenow={getProgressPercentage(completed, total)}
      aria-valuemin={0}
      aria-valuemax={100}
      // Room on the right for half of the last star, which sits on the end of the bar.
      className="relative mr-6 h-12"
    >
      <span className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full bg-white/60">
        <span
          className="block h-full rounded-full bg-coral-500"
          style={{ width: `${String((completed / total) * 100)}%` }}
        />
      </span>
      {getStarPositions(modules, total).map((position) => {
        const earned = completed >= position;
        return (
          <Star
            key={position}
            aria-hidden="true"
            data-earned={earned}
            strokeWidth={1.5}
            style={{ left: `${String((position / total) * 100)}%` }}
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2',
              position === total ? 'size-10 sm:size-12' : 'size-5 sm:size-7',
              earned
                ? 'fill-yellow-500 text-yellow-800 drop-shadow-[0_0_6px_var(--color-yellow-200)]'
                : 'fill-white text-neutral-600',
            )}
          />
        );
      })}
    </div>
  );
}
