import { UserLivePreview } from '@/features/admin/users/components/UserLivePreview';
import type { UserStatus } from '@/features/admin/users/model/types';

interface StudentLivePreviewProps {
  userId?: string;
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
  userId,
  name,
  steamxId,
  schoolName,
  classLabel,
  guardianName,
  status,
  filledRequired,
  requiredFieldCount,
}: StudentLivePreviewProps) {
  const details = [classLabel.trim(), guardianName.trim() && `Guardian: ${guardianName.trim()}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <UserLivePreview
      singular="student"
      userId={userId}
      name={name}
      idLine={`${steamxId.trim() || 'ID assigned after creation'} · ${schoolName.trim() || 'School'}`}
      details={details}
      status={status}
      filledRequired={filledRequired}
      requiredFieldCount={requiredFieldCount}
    />
  );
}
