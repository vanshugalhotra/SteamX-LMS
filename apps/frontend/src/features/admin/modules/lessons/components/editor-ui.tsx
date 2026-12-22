// Small controls shared across the lesson editor; styles live in lesson-editor.css.
import type { KeyboardEvent } from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Pill-style single choice with radio semantics and arrow-key movement. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const move = (event: KeyboardEvent<HTMLSpanElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    onChange(next.value);
    const buttons = event.currentTarget.querySelectorAll('button');
    buttons.item(options.indexOf(next)).focus();
  };

  return (
    <span role="radiogroup" aria-label={label} className="le-seg" onKeyDown={move}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            disabled={disabled}
            onClick={() => {
              onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </span>
  );
}

/** A labelled segmented row ("Size [Small | Medium | Full]"). */
export function ControlRow<T extends string>(
  props: Parameters<typeof Segmented<T>>[0] & { className?: string },
) {
  const { className, ...segmented } = props;
  return (
    <div className={`le-ctl ${className ?? ''}`}>
      <span aria-hidden="true">{props.label}</span>
      <Segmented {...segmented} />
    </div>
  );
}
