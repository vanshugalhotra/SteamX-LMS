import { StatusChoice } from '@/components/form/StatusChoice';
import type { UserStatus } from '../model/types';

interface UserStatusSectionProps {
  value: UserStatus;
  onChange: (status: UserStatus) => void;
  plural: string;
  disabled?: boolean;
}

/** Status control for the user edit forms. The section title above it says "Account status". */
export function UserStatusSection({ value, onChange, plural, disabled }: UserStatusSectionProps) {
  return (
    <StatusChoice
      label="Account status"
      hideLabel
      descriptions={{
        ACTIVE: `Active ${plural} can sign in.`,
        INACTIVE: `Inactive ${plural} cannot sign in.`,
      }}
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
