import { KeyRound, UserMinus } from 'lucide-react';
import type { FilterOption } from '@/components/list/ListToolbar';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { SteamxIdCell } from '@/components/ui/steamx-id-cell';
import { classSectionLabel } from '@/features/class-sections/types';
import type { EnrolledStudent } from '../use-enrollment-actions';
import type { DeliveryEnrollment, DeliveryEnrollmentStatus } from '../model/types';

export type DeliveryEnrollmentStatusFilter = DeliveryEnrollmentStatus | 'ALL';

// "Enrolled", not "Active": a student with an inactive account can still be enrolled.
export const DELIVERY_ENROLLMENT_STATUS_FILTERS: FilterOption<DeliveryEnrollmentStatusFilter>[] = [
  { value: 'ACTIVE', label: 'Enrolled' },
  { value: 'REMOVED', label: 'Removed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'ALL', label: 'All' },
];

export const DELIVERY_ENROLLMENT_EMPTY_TEXT: Record<DeliveryEnrollmentStatusFilter, string> = {
  ACTIVE: 'No students yet',
  REMOVED: 'No removed students',
  COMPLETED: 'No completed students',
  ALL: 'No students yet',
};

const ENROLLMENT_STATUS_LABELS = {
  ACTIVE: 'Enrolled',
  REMOVED: 'Removed',
  COMPLETED: 'Completed',
} as const;
const ENROLLMENT_STATUS_VARIANTS = {
  ACTIVE: 'success',
  REMOVED: 'warning',
  COMPLETED: 'neutral',
} as const;

interface DeliveryEnrollmentColumnOptions {
  onRemove: (student: EnrolledStudent) => void;
  onReactivate: (student: EnrolledStudent) => void;
  pending: boolean;
  removingId: string | null;
  enrollingId: string | null;
  /** The delivery takes no students now. */
  locked: boolean;
  /** When set, enrolled rows get a menu with both actions instead of a Remove button. */
  onResetPassword?: (student: EnrolledStudent & { steamxId: string }) => void;
}

const toStudent = ({ studentId, name, steamxId }: DeliveryEnrollment) => ({
  id: studentId,
  name,
  steamxId,
});

export function getDeliveryEnrollmentColumns({
  onRemove,
  onReactivate,
  pending,
  removingId,
  enrollingId,
  locked,
  onResetPassword,
}: DeliveryEnrollmentColumnOptions): DataTableColumn<DeliveryEnrollment>[] {
  return [
    {
      key: 'student',
      header: 'Student',
      width: '2fr',
      cell: (enrollment) => (
        <NameCell
          id={enrollment.studentId}
          name={enrollment.name}
          detail={<SteamxIdCell steamxId={enrollment.steamxId} />}
        />
      ),
    },
    {
      key: 'class',
      header: 'Class',
      width: '1.5fr',
      mobileLabel: true,
      cell: (enrollment) => classSectionLabel(enrollment.classSection),
    },
    {
      key: 'status',
      header: 'Enrollment',
      width: '1fr',
      cell: (enrollment) => {
        return (
          <Badge dot variant={ENROLLMENT_STATUS_VARIANTS[enrollment.status]}>
            {ENROLLMENT_STATUS_LABELS[enrollment.status]}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      width: 'auto',
      className: '@3xl:justify-self-end',
      cell: (enrollment) =>
        enrollment.status === 'ACTIVE' ? (
          onResetPassword ? (
            <ActionMenu
              label={`Actions for ${enrollment.name}`}
              actions={[
                {
                  label: 'Reset password',
                  icon: KeyRound,
                  disabled: pending,
                  onSelect: () => {
                    onResetPassword(toStudent(enrollment));
                  },
                },
                {
                  label: 'Remove from delivery',
                  icon: UserMinus,
                  danger: true,
                  disabled: pending,
                  onSelect: () => {
                    onRemove(toStudent(enrollment));
                  },
                },
              ]}
            />
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                onRemove(toStudent(enrollment));
              }}
            >
              {removingId === enrollment.studentId ? 'Removing…' : 'Remove'}
            </Button>
          )
        ) : (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={pending || locked}
            onClick={() => {
              onReactivate(toStudent(enrollment));
            }}
          >
            {enrollingId === enrollment.studentId ? 'Re-enrolling…' : 'Re-enroll'}
          </Button>
        ),
    },
  ];
}
