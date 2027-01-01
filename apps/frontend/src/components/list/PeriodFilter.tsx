import { PERIODS, type Period } from '@/lib/period';
import { DayInput } from './DayInput';
import { FilterSelect } from './FilterSelect';

interface PeriodFilterProps {
  period: Period;
  from: string;
  to: string;
  onPeriodChange: (period: Period) => void;
  onFromChange: (day: string) => void;
  onToChange: (day: string) => void;
}

/** Ready-made periods. The two date fields only appear for custom dates. */
export function PeriodFilter({
  period,
  from,
  to,
  onPeriodChange,
  onFromChange,
  onToChange,
}: PeriodFilterProps) {
  return (
    <>
      <FilterSelect
        label="Filter by date"
        options={PERIODS}
        value={period}
        onChange={onPeriodChange}
      />
      {period === 'CUSTOM' && (
        <div className="flex flex-wrap items-center gap-3 max-sm:*:basis-full">
          <DayInput label="From" value={from} max={to} onChange={onFromChange} />
          <DayInput label="To" value={to} min={from} onChange={onToChange} />
        </div>
      )}
    </>
  );
}
