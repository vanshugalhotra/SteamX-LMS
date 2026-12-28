import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { AsyncSelect, type AsyncOption, type AsyncSelectProps } from './async-select';
import { Button } from './button';

interface AsyncMultiSelectProps extends Omit<
  AsyncSelectProps,
  'value' | 'onChange' | 'initialLabel' | 'onSelectOption'
> {
  selectedOptions: readonly AsyncOption[];
  onChange: (options: AsyncOption[]) => void;
  selectedLabel?: string;
  maxSelected?: number;
  disableRemove?: boolean;
}

export function AsyncMultiSelect({
  selectedOptions,
  onChange,
  selectedLabel = 'Selected options',
  maxSelected,
  disableRemove,
  excludeValues = [],
  disabled,
  ...selectProps
}: AsyncMultiSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedValue, setSelectedValue] = useState('');
  const selectedIds = selectedOptions.map((option) => option.value);
  const selectionLimitReached = maxSelected !== undefined && selectedOptions.length >= maxSelected;

  const addOption = (option: AsyncOption) => {
    if ((disabled ?? false) || selectionLimitReached || selectedIds.includes(option.value)) return;
    onChange([...selectedOptions, option]);
    setSelectedValue('');
  };

  const removeOption = (index: number) => {
    flushSync(() => {
      onChange(selectedOptions.filter((_, optionIndex) => optionIndex !== index));
    });
    // The pressed button is gone: go to the next one, or back to the search.
    const buttons = containerRef.current?.querySelectorAll<HTMLElement>('li button');
    const next = buttons?.[Math.min(index, buttons.length - 1)];
    (next ?? containerRef.current?.querySelector('input'))?.focus();
  };

  return (
    <div ref={containerRef} className="space-y-2">
      <AsyncSelect
        {...selectProps}
        value={selectedValue}
        onChange={setSelectedValue}
        onSelectOption={addOption}
        excludeValues={[...excludeValues, ...selectedIds]}
        disabled={(disabled ?? false) || selectionLimitReached}
      />
      {selectedOptions.length > 0 && (
        <ul aria-label={selectedLabel} className="flex flex-wrap gap-2">
          {selectedOptions.map((option, index) => (
            <li key={option.value}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={disableRemove ?? disabled}
                aria-label={`Remove ${option.label}${option.description ? ` (${option.description})` : ''}`}
                onClick={() => {
                  removeOption(index);
                }}
              >
                {option.label}
                {option.description && (
                  <span className="text-xs font-normal text-neutral-600">{option.description}</span>
                )}
                <X className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
