import { useId } from 'react';

/** One click per level. Native radios, so arrow keys and screen readers work. */
export function GradeLevelPicker({
  label,
  description,
  levels,
  value,
  disabled,
  onChange,
}: {
  label: string;
  description?: string | null;
  levels: { code: string; letter: string }[];
  value: string;
  disabled: boolean;
  onChange: (code: string) => void;
}) {
  const name = useId();
  const chosen = levels.find(({ code }) => code === value);

  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-semibold">
        {label}
        {chosen && (
          <span className="ml-2 font-normal text-teal-800">
            {chosen.code} ({chosen.letter})
          </span>
        )}
      </legend>
      {description && <p className="text-xs text-gray-600">{description}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {levels.map(({ code }) => (
          <label
            key={code}
            className="grid h-9 min-w-10 cursor-pointer place-items-center rounded-lg border border-gray-200 bg-white px-2 text-sm font-medium hover:border-gray-400 has-checked:border-brand-navy has-checked:bg-brand-navy has-checked:text-white has-focus-visible:ring-4 has-focus-visible:ring-ring/40 has-disabled:cursor-not-allowed has-disabled:opacity-60"
          >
            <input
              type="radio"
              name={name}
              value={code}
              checked={code === value}
              onChange={() => {
                onChange(code);
              }}
              className="sr-only"
            />
            {code}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
