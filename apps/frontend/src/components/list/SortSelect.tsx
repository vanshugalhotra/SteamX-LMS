import { ArrowUpDown } from 'lucide-react';
import { Select } from '@/components/ui/select';

interface SortSelectProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SortSelect<T extends string>({ options, value, onChange }: SortSelectProps<T>) {
  return (
    <label className="relative flex items-center sm:ml-auto">
      <span className="sr-only">Sort by</span>
      <ArrowUpDown
        className="pointer-events-none absolute left-3 size-4 text-neutral-500"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <Select
        title="Sort by"
        className="min-w-44 pl-9 max-sm:w-full"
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
    </label>
  );
}
