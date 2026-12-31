import { KeyRound, UserMinus } from 'lucide-react';
import type { FilterOption } from '@/components/list/ListToolbar';
import { ActionMenu } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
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

export function getDeliveryEnrollmentColumns(
  onRemove: (studentId: string) => void,
  onReactivate: (studentId: string) => void,
  pending: boolean,
  removingId: string | null,
  reactivatingId: string | null,
  enrollmentWritesBlocked: boolean,
  /** Teacher-only: ACTIVE rows then get a menu with both actions. */
  onResetPassword?: (studentId: string) => void,
): DataTableColumn<DeliveryEnrollment>[] {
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
      cell: (enrollment) =>
        `${enrollment.classSection.className} - ${enrollment.classSection.sectionName}`,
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
                    onResetPassword(enrollment.studentId);
                  },
                },
                {
                  label: 'Remove from delivery',
                  icon: UserMinus,
                  danger: true,
                  disabled: pending,
                  onSelect: () => {
                    onRemove(enrollment.studentId);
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
                onRemove(enrollment.studentId);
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
            disabled={pending || enrollmentWritesBlocked}
            onClick={() => {
              onReactivate(enrollment.studentId);
            }}
          >
            {reactivatingId === enrollment.studentId ? 'Re-enrolling…' : 'Re-enroll'}
          </Button>
        ),
    },
  ];
}
