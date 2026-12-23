import { Select } from '@/components/ui/select';

interface SortSelectProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SortSelect<T extends string>({ options, value, onChange }: SortSelectProps<T>) {
  return (
    <label className="flex items-center gap-2 text-sm whitespace-nowrap text-neutral-600">
      Sort by
      <Select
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
