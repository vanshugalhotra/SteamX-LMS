import { formatDayMonthYear } from '@/lib/date-helper';
import { cn } from '@/lib/utils';
import {
  describeTermTiming,
  getDaysLeft,
  getTermProgress,
  isRenewedWithoutGap,
  type SubscriptionTerm,
} from '../model/rules';

/** The term as a line from its first to its last day, with a marker for today. */
export function TermTimeline({ term, barClass }: { term: SubscriptionTerm; barClass: string }) {
  const { status, startDate, endDate, nextTerm } = term;
  const endsSoon = getDaysLeft(term) !== null;
  const progress = `${String(getTermProgress(term))}%`;
  // Without a gap, the timing text already says how far the renewal reaches.
  const showNextTerm = nextTerm && !(status === 'ACTIVE' && isRenewedWithoutGap(term));

  return (
    <div className="mt-5">
      <p
        className={cn('text-sm font-semibold', endsSoon ? 'text-warning-ink' : 'text-neutral-900')}
      >
        {describeTermTiming(term)}
      </p>
      <div aria-hidden="true" className="relative mt-2.5 h-2 rounded-full bg-neutral-200">
        <div className={cn('h-full rounded-full', barClass)} style={{ width: progress }} />
        {status === 'ACTIVE' && (
          <span
            className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-3 border-neutral-900 bg-white"
            style={{ left: progress }}
          />
        )}
      </div>
      <p className="mt-2 flex justify-between gap-3 text-xs text-neutral-600">
        <span>
          <span className="sr-only">From </span>
          {formatDayMonthYear(startDate)}
        </span>
        <span>
          <span className="sr-only">until </span>
          {formatDayMonthYear(endDate)}
        </span>
      </p>
      {showNextTerm && (
        <p className="mt-2 text-xs text-neutral-600">
          {`Next term: ${formatDayMonthYear(nextTerm.startDate)} – ${formatDayMonthYear(nextTerm.endDate)}`}
        </p>
      )}
    </div>
  );
}
