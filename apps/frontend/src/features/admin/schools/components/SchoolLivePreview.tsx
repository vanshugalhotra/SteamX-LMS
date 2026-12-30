import { CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SchoolPalette } from '../config/school-palettes';
import type { SchoolFormValues } from '../model/schemas';
import { SchoolCardContent } from './SchoolCardContent';

interface SchoolLivePreviewProps {
  values: SchoolFormValues;
  /** A new school has no status or colour of its own yet. */
  isNew: boolean;
  palette: SchoolPalette;
  filledRequired: number;
  requiredFieldCount: number;
}

/** The school's card as it will look in the list, updated while typing. */
export function SchoolLivePreview({
  values,
  isNew,
  palette,
  filledRequired,
  requiredFieldCount,
}: SchoolLivePreviewProps) {
  const complete = filledRequired === requiredFieldCount;

  return (
    <aside aria-labelledby="school-live-preview-title">
      <div className="overflow-hidden rounded-lg border border-border bg-white">
        <h2
          id="school-live-preview-title"
          className="px-5 py-3 font-sans text-sm font-medium text-neutral-600"
        >
          Live preview
        </h2>
        <SchoolCardContent
          palette={palette}
          school={{
            ...values,
            name: values.name.trim() || 'Your new school',
            code: values.code.trim() || 'CODE',
            city: values.city.trim() || 'City',
            state: values.state.trim() || 'State',
            status: isNew ? undefined : values.status,
          }}
        />
        <div className="border-t border-border px-5 py-4">
          <div
            role="progressbar"
            aria-label="Required fields completed"
            aria-valuemin={0}
            aria-valuemax={requiredFieldCount}
            aria-valuenow={filledRequired}
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${String(requiredFieldCount)}, minmax(0, 1fr))` }}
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
              <CircleCheck className="size-4 text-success" strokeWidth={1.75} aria-hidden="true" />
            )}
            <p>
              {filledRequired} of {requiredFieldCount} required fields filled
            </p>
          </div>
        </div>
      </div>
      {isNew && (
        <p className="mt-2 text-xs text-neutral-600">
          The school gets its own cover colour when you create it.
        </p>
      )}
    </aside>
  );
}
