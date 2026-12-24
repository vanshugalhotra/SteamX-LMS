import { UserLivePreview } from '@/features/admin/users/components/UserLivePreview';
import type { UserStatus } from '@/features/admin/users/model/types';

interface TeacherLivePreviewProps {
  name: string;
  steamxId: string;
  schoolName: string;
  email: string;
  primaryAssignment: string;
  status?: UserStatus;
  filledRequired: number;
  requiredFieldCount: number;
}

export function TeacherLivePreview({
  name,
  steamxId,
  schoolName,
  email,
  primaryAssignment,
  status,
  filledRequired,
  requiredFieldCount,
}: TeacherLivePreviewProps) {
  const details = [primaryAssignment.trim(), email.trim()].filter(Boolean).join(' · ');

  return (
    <UserLivePreview
      singular="teacher"
      name={name}
      idLine={`${steamxId.trim() || 'ID assigned after creation'} · ${schoolName.trim() || 'School'}`}
      details={details}
      status={status}
      filledRequired={filledRequired}
      requiredFieldCount={requiredFieldCount}
    />
  );
}
