import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

// Soft category tints; "plain" is the default white card.
const TONES = {
  teal: 'border-teal-200 bg-teal-50',
  yellow: 'border-yellow-300 bg-yellow-50',
  coral: 'border-coral-200 bg-coral-50',
  rose: 'border-magenta-200 bg-magenta-50',
  plain: 'border-border bg-white',
} as const;

interface StatsCardProps {
  label: string;
  value: number | undefined;
  hint?: string;
  tone?: keyof typeof TONES;
  isPending?: boolean;
}

export function StatsCard({ label, value, hint, tone = 'plain', isPending }: StatsCardProps) {
  return (
    <div
      className={cn(
        'flex min-h-30 flex-col justify-between rounded-lg border p-4 text-neutral-900',
        TONES[tone],
      )}
    >
      <div>
        <p className="text-sm font-medium text-neutral-600">{label}</p>
        {isPending ? (
          <Skeleton className="mt-2 h-8 w-16" />
        ) : (
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {value?.toLocaleString() ?? '-'}
          </p>
        )}
      </div>
      {hint && <p className="mt-3 text-xs text-neutral-600">{hint}</p>}
    </div>
  );
}
