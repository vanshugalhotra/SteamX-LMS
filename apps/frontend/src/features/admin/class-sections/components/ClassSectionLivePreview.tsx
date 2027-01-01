import { School, UsersRound } from 'lucide-react';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { PreviewCover } from '@/components/form/PreviewCover';
import { PreviewDetails } from '@/components/form/PreviewDetails';
import type { AvatarTone } from '@/components/ui/avatar-tones';
import { classSectionInitials, isWholeClass } from '@/features/class-sections/types';

export function ClassSectionLivePreview({
  className,
  sectionName,
  schoolName,
  isEdit,
  tone,
  filledRequired,
  requiredFieldCount,
}: {
  className: string;
  sectionName: string;
  schoolName: string;
  isEdit: boolean;
  tone: AvatarTone;
  filledRequired: number;
  requiredFieldCount: number;
}) {
  // A new class without a section is saved as "All".
  const section = sectionName.trim() || (isEdit ? '' : 'All');

  return (
    <LivePreviewCard filledRequired={filledRequired} requiredFieldCount={requiredFieldCount}>
      <PreviewCover tone={tone}>
        {/* A blackboard with the same letters as the avatar in the list. */}
        <g className="fill-neutral-600">
          <path d="M362 88h5l-10 29h-5z" />
          <path d="M433 88h5l10 29h-5z" />
        </g>
        <rect x="340" y="28" width="120" height="68" rx="4" className={tone.solid} />
        <rect x="346" y="34" width="108" height="56" rx="2" className="fill-neutral-800" />
        <text x="400" y="73" textAnchor="middle" className="fill-white text-[32px] font-semibold">
          {classSectionInitials({ className, sectionName: section }) || 'ABC'}
        </text>
      </PreviewCover>
      <p className="px-5 pt-5 wrap-anywhere text-base leading-snug font-semibold text-neutral-900">
        {className.trim() || 'Your new class'} - {section || 'Section'}
      </p>
      <PreviewDetails
        tint={tone.tint}
        details={[
          { icon: School, label: 'School', value: schoolName, placeholder: 'No school chosen' },
          {
            icon: UsersRound,
            label: 'Section',
            value:
              section && (isWholeClass(section) ? 'One group for the class' : `Section ${section}`),
            placeholder: 'No section added',
          },
        ]}
      />
    </LivePreviewCard>
  );
}
