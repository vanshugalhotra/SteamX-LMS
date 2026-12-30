import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { PreviewCover } from '@/components/form/PreviewCover';
import { PreviewDetails, type PreviewDetail } from '@/components/form/PreviewDetails';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { avatarTone, INACTIVE_TONE } from '@/components/ui/avatar-tones';
import type { UserStatus } from '../model/types';
import { UserStatusBadge } from './UserStatusBadge';

interface UserLivePreviewProps {
  /** e.g. "teacher": used for the placeholder name. */
  singular: string;
  /** Gives the avatar the same colour as in the list. A new user has no id yet. */
  userId?: string;
  name: string;
  steamxId: string;
  /** Shown while there is no SteamX ID. */
  steamxIdPlaceholder?: string;
  details: PreviewDetail[];
  status?: UserStatus;
  filledRequired: number;
  requiredFieldCount: number;
}

/** Preview card beside the teacher, student and admin forms. */
export function UserLivePreview({
  singular,
  userId = singular,
  name,
  steamxId,
  steamxIdPlaceholder = 'The SteamX ID is made when you save',
  details,
  status,
  filledRequired,
  requiredFieldCount,
}: UserLivePreviewProps) {
  const displayName = name.trim();
  const id = steamxId.trim();
  const tone = status === 'INACTIVE' ? INACTIVE_TONE : avatarTone(userId);

  return (
    <LivePreviewCard filledRequired={filledRequired} requiredFieldCount={requiredFieldCount}>
      <PreviewCover tone={tone} />
      <div className="flex items-end justify-between gap-3 px-5">
        <AvatarInitial
          name={displayName || '?'}
          colorId={userId}
          className="relative -mt-8 size-16 text-xl ring-4 ring-white"
        />
        {status && <UserStatusBadge status={status} />}
      </div>
      <div className="px-5 pt-3">
        <p className="wrap-anywhere text-base leading-snug font-semibold text-neutral-900">
          {displayName || `Your new ${singular}`}
        </p>
        {id ? (
          <p className="mt-1 wrap-anywhere font-mono text-xs text-neutral-600">{id}</p>
        ) : (
          <p className="mt-1 text-xs text-neutral-500">{steamxIdPlaceholder}</p>
        )}
      </div>
      <PreviewDetails details={details} tint={tone.tint} />
    </LivePreviewCard>
  );
}
