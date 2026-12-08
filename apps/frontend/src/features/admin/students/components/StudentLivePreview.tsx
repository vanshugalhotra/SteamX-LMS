import { UserStatusBadge } from '@/features/admin/users/components/UserStatusBadge';
import type { UserStatus } from '@/features/admin/users/model/types';

interface StudentLivePreviewProps {
  name: string;
  steamxId: string;
  schoolName: string;
  classLabel: string;
  guardianName: string;
  status?: UserStatus;
  filledRequired: number;
  requiredFieldCount: number;
}

export function StudentLivePreview({
  name,
  steamxId,
  schoolName,
  classLabel,
  guardianName,
  status,
  filledRequired,
  requiredFieldCount,
}: StudentLivePreviewProps) {
  const studentName = name.trim();
  const details = [classLabel.trim(), guardianName.trim() && `Guardian: ${guardianName.trim()}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <aside
      aria-labelledby="student-live-preview-title"
      className="relative h-fit overflow-hidden rounded-3xl bg-brand-navy p-5 text-white sm:p-6"
    >
      <span
        aria-hidden="true"
        className="absolute -right-10 -top-12 z-0 size-40 rounded-full bg-linear-to-br from-teal-500 via-coral-500 to-blue-500"
      />
      <div className="relative z-10">
        <h2 id="student-live-preview-title" className="text-sm font-semibold text-white/75">
          Live preview
        </h2>
        <div className="mt-5 flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-magenta-500 text-xl font-bold text-brand-navy">
            {studentName.charAt(0).toUpperCase() || '?'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="wrap-break-word text-base font-semibold">
              {studentName || 'Your new student'}
            </p>
            <p className="mt-1 wrap-break-word text-xs text-white/70">
              {steamxId.trim() || 'ID assigned after creation'} · {schoolName.trim() || 'School'}
            </p>
            {details && <p className="mt-1 wrap-break-word text-xs text-white/70">{details}</p>}
          </div>
          {status && <UserStatusBadge status={status} />}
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
