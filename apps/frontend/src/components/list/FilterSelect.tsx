import { Select } from '@/components/ui/select';

interface FilterSelectProps<T extends string> {
  /** Read by screen readers, e.g. "Filter by type". The options must make sense without it. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A small filter with a few fixed choices, inside a `FilterBar`. */
export function FilterSelect<T extends string>({
  label,
  options,
  value,
  onChange,
}: FilterSelectProps<T>) {
  return (
    <div>
      <Select
        aria-label={label}
        className="min-w-36 max-sm:w-full"
        value={value}
        onChange={(event) => {
          const next = options.find((option) => option.value === event.target.value);
          if (next) onChange(next.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
