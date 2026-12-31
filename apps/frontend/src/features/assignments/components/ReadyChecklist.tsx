import { Circle, CircleCheck } from 'lucide-react';
import { cardClass } from '@/components/ui/card-styles';
import { cn } from '@/lib/utils';

/** Beside a draft: what is still missing before others can see it. */
export function ReadyChecklist({
  title,
  readyTitle,
  steps,
  note,
}: {
  title: string;
  /** Replaces the title once every step is done. */
  readyTitle: string;
  steps: { label: string; done: boolean }[];
  note: string;
}) {
  const doneCount = steps.filter(({ done }) => done).length;
  const ready = doneCount === steps.length;

  return (
    <section aria-labelledby="ready-title" className={cn(cardClass, 'sm:p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="ready-title" className="font-sans text-base font-semibold text-neutral-900">
          {ready ? readyTitle : title}
        </h2>
        <p className="text-xs font-medium text-neutral-600">
          {doneCount} of {steps.length}
        </p>
      </div>
      <div aria-hidden="true" className="mt-3 flex gap-1.5">
        {steps.map(({ label }, index) => (
          <span
            key={label}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors motion-reduce:transition-none',
              index < doneCount ? 'bg-teal-500' : 'bg-neutral-200',
            )}
          />
        ))}
      </div>
      <ul className="mt-4 space-y-3 text-sm">
        {steps.map(({ label, done }) => {
          const Icon = done ? CircleCheck : Circle;
          return (
            <li key={label} className="flex items-start gap-2.5">
              <Icon
                role="img"
                aria-label={done ? 'Done' : 'To do'}
                className={cn(
                  'mt-0.5 size-4.5 shrink-0',
                  done ? 'text-success' : 'text-neutral-400',
                )}
                strokeWidth={1.75}
              />
              <span className={done ? 'text-neutral-600' : 'font-medium text-neutral-900'}>
                {label}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-border pt-3 text-xs text-neutral-600">{note}</p>
    </section>
  );
}
