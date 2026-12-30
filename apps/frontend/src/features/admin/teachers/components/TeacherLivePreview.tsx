import { BookOpen, Mail, School } from 'lucide-react';
import { UserLivePreview } from '@/features/admin/users/components/UserLivePreview';
import type { UserStatus } from '@/features/admin/users/model/types';

interface TeacherLivePreviewProps {
  userId?: string;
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
  userId,
  name,
  steamxId,
  schoolName,
  email,
  primaryAssignment,
  status,
  filledRequired,
  requiredFieldCount,
}: TeacherLivePreviewProps) {
  return (
    <UserLivePreview
      singular="teacher"
      userId={userId}
      name={name}
      steamxId={steamxId}
      details={[
        { icon: School, label: 'School', value: schoolName, placeholder: 'No school chosen' },
        { icon: Mail, label: 'Email', value: email, placeholder: 'No email added' },
        {
          icon: BookOpen,
          label: 'Primary assignment',
          value: primaryAssignment,
          placeholder: 'No primary assignment',
        },
      ]}
      status={status}
      filledRequired={filledRequired}
      requiredFieldCount={requiredFieldCount}
    />
  );
}
