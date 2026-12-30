import type { FilterOption } from '@/components/list/ListToolbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { SteamxIdCell } from '../../users/components/SteamxIdCell';
import type { DeliveryEnrollment, DeliveryEnrollmentStatus } from '../model/types';

export type DeliveryEnrollmentStatusFilter = DeliveryEnrollmentStatus | 'ALL';

export const DELIVERY_ENROLLMENT_STATUS_FILTERS: FilterOption<DeliveryEnrollmentStatusFilter>[] = [
  { value: 'ACTIVE', label: 'Active' },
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
  ACTIVE: 'Active',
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
  /** Teacher-only: shown for ACTIVE rows when provided. */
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
      header: 'Status',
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
      // A fixed width keeps the columns in line, since each row has different buttons.
      width: '15rem',
      className: '@3xl:justify-self-end',
      cell: (enrollment) =>
        enrollment.status === 'ACTIVE' ? (
          <div className="flex gap-2">
            {onResetPassword && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={pending}
                aria-label={`Reset password for ${enrollment.name}`}
                onClick={() => {
                  onResetPassword(enrollment.studentId);
                }}
              >
                Reset password
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="dangerOutline"
              disabled={pending}
              onClick={() => {
                onRemove(enrollment.studentId);
              }}
            >
              {removingId === enrollment.studentId ? 'Removing…' : 'Remove'}
            </Button>
          </div>
        ) : (
          <div className="space-y-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending || enrollmentWritesBlocked}
              onClick={() => {
                onReactivate(enrollment.studentId);
              }}
            >
              {reactivatingId === enrollment.studentId ? 'Reactivating…' : 'Reactivate'}
            </Button>
            {enrollment.status === 'COMPLETED' && (
              <p className="text-[11px] text-gray-600">
                Completed enrollments can&apos;t be removed.
              </p>
            )}
          </div>
        ),
    },
  ];
}
