import { useId } from 'react';
import { cn } from '@/lib/utils';
import { levelTone } from '../model/level-tone';
import { LevelChip } from './LevelChip';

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
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-sm font-medium wrap-anywhere text-neutral-800">
        {label}
        {chosen && (
          <span className="ml-2 font-semibold text-neutral-900">
            <LevelChip level={chosen.code} /> {chosen.letter}
          </span>
        )}
      </legend>
      {description && <p className="mt-0.5 text-xs text-neutral-600">{description}</p>}
      {/* Two bands per line, with the lowest level beside them. One line where there is room. */}
      <div className="mt-2 grid grid-cols-7 gap-1 @lg:grid-cols-13">
        {levels.map(({ code, letter }) => (
          <label
            key={code}
            title={`${code} (${letter})`}
            className={cn(
              'grid h-9 cursor-pointer place-items-center rounded-lg border border-transparent text-sm font-medium text-neutral-900 transition-colors hover:border-neutral-500 has-checked:bg-primary has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:pointer-events-none has-disabled:opacity-60 motion-reduce:transition-none pointer-coarse:h-11',
              levelTone(code),
              code === levels.at(-1)?.code &&
                'col-start-7 row-span-2 row-start-1 h-auto @lg:col-start-13 @lg:row-span-1 pointer-coarse:h-auto',
            )}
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
