import { ChevronDown } from 'lucide-react';
import type { UseFormSetValue } from 'react-hook-form';
import type { ContactValues } from '../model/contact.schema';

interface ContactInterestSelectProps {
  setValue: UseFormSetValue<ContactValues>;
  interests: readonly string[];
  selected: string[];
  onToggle: (selected: string[]) => void;
  error?: string;
}

export function ContactInterestSelect({
  setValue,
  interests,
  selected,
  onToggle,
  error,
}: ContactInterestSelectProps) {
  const selectedCount = selected.length;
  const summary =
    selectedCount === 0
      ? 'Select one or more'
      : `${String(selectedCount)} interest${selectedCount === 1 ? '' : 's'} selected`;

  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border-2 border-coral-200 bg-white px-4 py-3 text-sm font-medium outline-none hover:border-brand-navy focus-visible:ring-4 focus-visible:ring-ring/40">
        <span>{summary}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 transition-transform group-open:rotate-180"
        />
      </summary>
      <fieldset className="mt-2 grid gap-2 rounded-xl border-2 border-ink bg-white p-2 shadow-[4px_4px_0_0_var(--color-ink)] sm:grid-cols-2">
        <legend className="sr-only">Interested in</legend>
        {interests.map((interest) => (
          <label
            key={interest}
            className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-coral-200 px-3 py-2.5 text-sm font-medium has-checked:border-brand-navy has-checked:bg-teal-100"
          >
            <input
              className="size-4 accent-brand-navy"
              type="checkbox"
              value={interest}
              checked={selected.includes(interest)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...selected, interest]
                  : selected.filter((value) => value !== interest);
                setValue('interests', next, { shouldValidate: true });
                onToggle(next);
              }}
            />
            {interest}
          </label>
        ))}
      </fieldset>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </details>
  );
}
