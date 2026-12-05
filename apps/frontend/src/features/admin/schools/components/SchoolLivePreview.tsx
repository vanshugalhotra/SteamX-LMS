import type { SchoolStatus } from '../model/types';
import { SchoolStatusBadge } from './SchoolStatusBadge';

interface SchoolLivePreviewProps {
  name: string;
  code: string;
  city: string;
  state: string;
  status?: SchoolStatus;
  filledRequired: number;
  requiredFieldCount: number;
}

export function SchoolLivePreview({
  name,
  code,
  city,
  state,
  status,
  filledRequired,
  requiredFieldCount,
}: SchoolLivePreviewProps) {
  const schoolName = name.trim();

  return (
    <aside
      aria-labelledby="school-live-preview-title"
      className="relative h-fit overflow-hidden rounded-3xl bg-brand-navy p-5 text-white sm:p-6"
    >
      <span
        aria-hidden="true"
        className="absolute -right-10 -top-12 z-0 size-40 rounded-full bg-linear-to-br from-teal-500 via-coral-500 to-blue-500"
      />
      <div className="relative z-10">
        <h2 id="school-live-preview-title" className="text-sm font-semibold text-white/75">
          Live preview
        </h2>
        <div className="mt-5 flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-magenta-500 text-xl font-bold text-brand-navy">
            {schoolName.charAt(0).toUpperCase() || '?'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="wrap-break-word text-base font-semibold">
              {schoolName || 'Your new school'}
            </p>
            <p className="mt-1 wrap-break-word text-xs text-white/70">
              {code.trim() || 'CODE'} · {city.trim() || 'City'}, {state.trim() || 'State'}
            </p>
          </div>
          {status && <SchoolStatusBadge status={status} />}
        </div>
        <div
          role="progressbar"
          aria-label="Required fields completed"
          aria-valuemin={0}
          aria-valuemax={requiredFieldCount}
          aria-valuenow={filledRequired}
          className="mt-5 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${String(requiredFieldCount)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: requiredFieldCount }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`h-1.5 rounded-full ${index < filledRequired ? 'bg-teal-400' : 'bg-white/20'}`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs font-semibold text-white">
          {filledRequired} of {requiredFieldCount} required fields filled
        </p>
      </div>
    </aside>
  );
}
