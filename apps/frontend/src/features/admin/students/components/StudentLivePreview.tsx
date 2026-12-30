import { School, UserRound, UsersRound } from 'lucide-react';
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
  return (
    <UserLivePreview
      singular="student"
      userId={userId}
      name={name}
      steamxId={steamxId}
      details={[
        { icon: School, label: 'School', value: schoolName, placeholder: 'No school chosen' },
        { icon: UsersRound, label: 'Class', value: classLabel, placeholder: 'No class chosen' },
        {
          icon: UserRound,
          label: 'Guardian',
          value: guardianName.trim() && `${guardianName.trim()} (guardian)`,
          placeholder: 'No guardian added',
        },
      ]}
      status={status}
      filledRequired={filledRequired}
      requiredFieldCount={requiredFieldCount}
    />
  );
}
