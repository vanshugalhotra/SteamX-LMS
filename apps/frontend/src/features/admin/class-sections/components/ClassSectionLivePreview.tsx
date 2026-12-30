import { School, UsersRound } from 'lucide-react';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';

export function ClassSectionLivePreview({
  className,
  sectionName,
  schoolName,
  isEdit,
  filledRequired,
  requiredFieldCount,
}: {
  className: string;
  sectionName: string;
  schoolName: string;
  isEdit: boolean;
  filledRequired: number;
  requiredFieldCount: number;
}) {
  return (
    <LivePreviewCard filledRequired={filledRequired} requiredFieldCount={requiredFieldCount}>
      <div aria-hidden="true" className="h-16 bg-primary-tint" />
      <div className="px-5 pb-5">
        <span
          aria-hidden="true"
          className="-mt-7 grid size-14 place-items-center rounded-lg bg-yellow-200 text-yellow-900 ring-4 ring-white"
        >
          <UsersRound className="size-6" strokeWidth={1.75} />
        </span>
        <p className="mt-3 wrap-anywhere text-lg font-semibold text-neutral-900">
          {className.trim() || 'Your new class'} -{' '}
          {sectionName.trim() || (isEdit ? 'Section' : 'All')}
        </p>
        <div className="mt-1 flex items-center gap-1.5 text-sm text-neutral-600">
          <School className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <p className="min-w-0 wrap-anywhere">{schoolName.trim() || 'School'}</p>
        </div>
      </div>
    </LivePreviewCard>
  );
}
