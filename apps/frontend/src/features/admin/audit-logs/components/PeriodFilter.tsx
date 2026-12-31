import { FilterSelect } from '@/components/list/FilterSelect';
import { Input } from '@/components/ui/input';
import { PERIODS, type Period } from '../model/audit-period';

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

function DayInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (day: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-neutral-600">
      <span className="max-sm:w-10">{label}</span>
      <Input
        type="date"
        className="w-40 max-sm:flex-1"
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
