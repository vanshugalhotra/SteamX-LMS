import { Input } from '@/components/ui/input';

/** A date filter. `min` and `max` only limit the calendar: a typed day can still be outside them. */
export function DayInput({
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
