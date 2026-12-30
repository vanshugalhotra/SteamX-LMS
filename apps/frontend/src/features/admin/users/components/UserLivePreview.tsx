import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import type { UserStatus } from '../model/types';
import { UserStatusBadge } from './UserStatusBadge';

interface UserLivePreviewProps {
  /** e.g. "teacher": used for the placeholder name. */
  singular: string;
  /** Gives the avatar the same colour as in the list. A new user has no id yet. */
  userId?: string;
  name: string;
  /** Line under the name: the SteamX ID, and the school for school users. */
  idLine: string;
  details: string;
  status?: UserStatus;
  filledRequired: number;
  requiredFieldCount: number;
}

/** Preview card beside the teacher, student and admin forms. */
export function UserLivePreview({
  singular,
  userId = singular,
  name,
  idLine,
  details,
  status,
  filledRequired,
  requiredFieldCount,
}: UserLivePreviewProps) {
  const displayName = name.trim();

  return (
    <LivePreviewCard filledRequired={filledRequired} requiredFieldCount={requiredFieldCount}>
      <div aria-hidden="true" className="h-16 bg-primary-tint" />
      <div className="px-5 pb-5">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <AvatarInitial
            name={displayName || '?'}
            seed={userId}
            className="size-14 text-lg ring-4 ring-white"
          />
          {status && <UserStatusBadge status={status} />}
        </div>
        <p className="mt-3 wrap-anywhere text-base font-semibold text-neutral-900">
          {displayName || `Your new ${singular}`}
        </p>
        <p className="mt-1 wrap-anywhere text-sm text-neutral-600">{idLine}</p>
        {details && <p className="mt-1 wrap-anywhere text-sm text-neutral-600">{details}</p>}
      </div>
    </LivePreviewCard>
  );
}
