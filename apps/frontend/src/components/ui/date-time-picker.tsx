/** A date and a time of day, picked separately. The value is local time: YYYY-MM-DDTHH:mm. */
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Popover } from '@base-ui/react/popover';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { flushSync } from 'react-dom';
import { addMonths, monthWeeks } from '@/lib/calendar';
import { formatDate } from '@/lib/date-helper';
import { toDateTimeLocal } from '@/lib/due-date';
import { addDays } from '@/lib/india-date';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { controlClass } from './control-styles';
import { Select } from './select';

const END_OF_DAY = '23:59';
const HALF_HOURS = Array.from(
  { length: 48 },
  (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
);
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORTCUTS = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In 1 week', days: 7 },
  { label: 'In 2 weeks', days: 14 },
];

const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  formatDate(`${day}T00:00`, undefined, options);

interface DateTimePickerProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Name of the time menu, e.g. "Due time". */
  timeLabel: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Use inside a `FormField`: the date button takes its name from the field's label. */
export function DateTimePicker({
  id,
  value,
  onChange,
  disabled,
  timeLabel,
  ...aria
}: DateTimePickerProps) {
  const valueId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  const [open, setOpen] = useState(false);
  /** The dialog around the field, if any. */
  const [dialog, setDialog] = useState<HTMLElement | null>(null);
  /** The day the arrow keys are on. Its month is the one on screen. */
  const [cursor, setCursor] = useState('');
  const [day = '', time = ''] = value ? value.split('T') : [];
  const today = toDateTimeLocal(new Date().toISOString()).slice(0, 10);
  // A time saved earlier may fall between the half hours.
  const times = [...new Set([...HALF_HOURS, END_OF_DAY, ...(time ? [time] : [])])].sort();

  const choose = (next: string) => {
    onChange(next && `${next}T${time || END_OF_DAY}`);
    setOpen(false);
  };

  const focusDay = () =>
    gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]') ?? null;

  const onGridKeyDown = (event: KeyboardEvent) => {
    const weekday = (new Date(`${cursor}T00:00Z`).getUTCDay() + 6) % 7;
    const moves: Partial<Record<string, string>> = {
      ArrowLeft: addDays(cursor, -1),
      ArrowRight: addDays(cursor, 1),
      ArrowUp: addDays(cursor, -7),
      ArrowDown: addDays(cursor, 7),
      Home: addDays(cursor, -weekday),
      End: addDays(cursor, 6 - weekday),
      PageUp: addMonths(cursor, -1),
      PageDown: addMonths(cursor, 1),
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    flushSync(() => {
      setCursor(next);
    });
    focusDay()?.focus();
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) {
            setCursor(day || today);
            setDialog(triggerRef.current?.closest('dialog') ?? null);
          }
          setOpen(next);
        }}
      >
        <Popover.Trigger
          {...aria}
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-labelledby={`${id}-label ${valueId}`}
          className={cn(
            controlClass,
            'flex h-11 w-auto flex-1 basis-44 cursor-pointer items-center gap-2.5 px-3 text-left data-popup-open:border-primary data-popup-open:ring-1 data-popup-open:ring-primary',
          )}
        >
          <CalendarDays
            className="size-4 shrink-0 text-neutral-500"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span id={valueId} className={cn('truncate', !day && 'text-muted-foreground')}>
            {day
              ? formatDay(day, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Choose a date'}
          </span>
        </Popover.Trigger>
        {/* An open <dialog> covers everything outside it, so there the calendar goes inside. */}
        <Popover.Portal container={dialog ?? undefined}>
          <Popover.Positioner
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={8}
            positionMethod="fixed"
            // On a low screen it may cover the field, so that the whole month stays in sight.
            collisionAvoidance={{ side: 'shift', align: 'shift' }}
            className="z-50"
          >
            <Popover.Popup
              aria-label="Choose a date"
              initialFocus={focusDay}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return;
                // Close only the calendar, not a dialog around it.
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
              }}
              className="max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-white p-3 text-neutral-800 shadow-overlay outline-none"
            >
              <div className="grid grid-cols-2 gap-2">
                {SHORTCUTS.map(({ label, days }) => (
                  <Button
                    key={label}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      choose(addDays(today, days));
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Previous month"
                  onClick={() => {
                    setCursor(addMonths(cursor, -1));
                  }}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <p aria-live="polite" className="text-sm font-semibold text-neutral-900">
                  {cursor && formatDay(cursor, { month: 'long', year: 'numeric' })}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Next month"
                  onClick={() => {
                    setCursor(addMonths(cursor, 1));
                  }}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
              <table ref={gridRef} className="mt-1 w-full table-fixed text-sm">
                <thead>
                  <tr>
                    {WEEKDAYS.map((name) => (
                      <th
                        key={name}
                        scope="col"
                        abbr={name}
                        className="h-8 text-xs font-medium text-neutral-600"
                      >
                        {name.slice(0, 2)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody onKeyDown={onGridKeyDown}>
                  {cursor &&
                    monthWeeks(cursor).map((week) => (
                      <tr key={week[0]}>
                        {week.map((date) => (
                          <td key={date} className="h-10 p-0.5 text-center">
                            {date.slice(0, 7) === cursor.slice(0, 7) && (
                              <button
                                type="button"
                                tabIndex={date === cursor ? 0 : -1}
                                aria-label={formatDay(date, { dateStyle: 'full' })}
                                aria-pressed={date === day}
                                aria-current={date === today ? 'date' : undefined}
                                onClick={() => {
                                  choose(date);
                                }}
                                className={cn(
                                  'size-full cursor-pointer rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-ring',
                                  date === day
                                    ? 'bg-primary text-primary-foreground'
                                    : 'hover:bg-primary-tint hover:text-primary-dark',
                                  date === today &&
                                    date !== day &&
                                    'ring-1 ring-primary ring-inset',
                                  date < today && date !== day && 'font-normal text-neutral-500',
                                )}
                              >
                                {Number(date.slice(8))}
                              </button>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
              {day && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2 w-full"
                  onClick={() => {
                    choose('');
                  }}
                >
                  Clear date
                </Button>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {day && (
        <Select
          aria-label={timeLabel}
          value={time}
          disabled={disabled}
          className="flex-1 basis-40"
          onChange={(event) => {
            onChange(`${day}T${event.target.value}`);
          }}
        >
          {times.map((option) => (
            <option key={option} value={option}>
              {formatDate(`2000-01-01T${option}`, undefined, { timeStyle: 'short' })}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
