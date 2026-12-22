import { useId, type KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Tailwind class for the small dot when this option is selected. */
  dotClass?: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  hideLabel?: boolean;
  compact?: boolean;
  /** Label sits to the left of a content-sized control instead of above a full-width one. */
  inline?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  hideLabel = false,
  compact = false,
  inline = false,
  className,
}: SegmentedControlProps<T>) {
  const labelId = useId();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const isBackward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const isForward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    if (!isBackward && !isForward && event.key !== 'Home' && event.key !== 'End') return;
    const enabled = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)'),
    );
    if (!enabled.length || !(event.target instanceof HTMLButtonElement)) return;
    const currentIndex = enabled.indexOf(event.target);
    if (currentIndex < 0) return;
    event.preventDefault();
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? enabled.length - 1
          : (currentIndex + (isBackward ? -1 : 1) + enabled.length) % enabled.length;
    const next = enabled[nextIndex];
    const value = next.dataset.value;
    const option = options.find((candidate) => candidate.value === value);
    if (!option) return;
    next.focus();
    onChange(option.value);
  };

  return (
    <div className={cn(inline && 'flex flex-wrap items-center gap-3', className)}>
      <p
        id={labelId}
        className={cn(
          'text-sm font-medium',
          inline ? 'text-neutral-600' : 'mb-1 text-neutral-800',
          hideLabel && 'sr-only',
        )}
      >
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={cn(
          'gap-1 rounded-lg border border-border bg-neutral-100 p-1',
          inline ? 'inline-grid max-w-full' : 'grid',
          compact ? 'h-9' : 'h-11',
        )}
        style={{
          gridTemplateColumns: `repeat(${String(options.length)}, ${inline ? 'max-content' : 'minmax(0, 1fr)'})`,
        }}
        onKeyDown={onKeyDown}
      >
        {options.map((option) => {
          const selected = option.value === value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              data-value={option.value}
              tabIndex={selected ? 0 : -1}
              disabled={disabled}
              onClick={() => {
                onChange(option.value);
              }}
              className={cn(
                'flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 font-medium text-neutral-600 outline-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
                compact ? 'text-xs' : 'text-sm',
                selected && 'bg-white text-neutral-900 shadow-sm',
              )}
            >
              {Icon ? (
                <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
              ) : option.dotClass ? (
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', option.dotClass)}
                />
              ) : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
