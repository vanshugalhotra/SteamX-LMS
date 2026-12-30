import { useId, type ReactNode } from 'react';
import { CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LivePreviewCardProps {
  /** Leave both out for a form with a single required field. */
  filledRequired?: number;
  requiredFieldCount?: number;
  /** What the record will look like once saved. */
  children: ReactNode;
  /** Small note under the card. */
  note?: string;
}

/** Card beside a form: the record as typed so far, and how many required fields are filled. */
export function LivePreviewCard({
  filledRequired = 0,
  requiredFieldCount = 0,
  children,
  note,
}: LivePreviewCardProps) {
  const titleId = useId();
  const complete = filledRequired === requiredFieldCount;

  return (
    <aside aria-labelledby={titleId}>
      <div className="overflow-hidden rounded-lg border border-border bg-white">
        <h2 id={titleId} className="px-5 py-3 font-sans text-sm font-medium text-neutral-600">
          Live preview
        </h2>
        {children}
        {requiredFieldCount > 0 && (
          <div className="border-t border-border px-5 py-4">
            <div
              role="progressbar"
              aria-label="Required fields completed"
              aria-valuemin={0}
              aria-valuemax={requiredFieldCount}
              aria-valuenow={filledRequired}
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${String(requiredFieldCount)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: requiredFieldCount }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 rounded-full transition-colors motion-reduce:transition-none',
                    index < filledRequired ? 'bg-teal-500' : 'bg-neutral-200',
                  )}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-neutral-700">
              {complete && (
                <CircleCheck
                  className="size-4 text-success"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <p>
                {filledRequired} of {requiredFieldCount} required fields filled
              </p>
            </div>
          </div>
        )}
      </div>
      {note && <p className="mt-2 text-xs text-neutral-600">{note}</p>}
    </aside>
  );
}
