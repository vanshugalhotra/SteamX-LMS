import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DataTableColumn } from '@/components/ui/data-table';
import { NameCell } from '@/components/ui/name-cell';
import { formatDate } from '@/lib/date-helper';
import type { DeliveryTeacher } from '../model/types';

export function getDeliveryTeacherColumns(
  onRemove: (teacherId: string) => void,
  pending: boolean,
  removingId: string | null,
): DataTableColumn<DeliveryTeacher>[] {
  return [
    {
      key: 'teacher',
      header: 'Teacher',
      width: '2fr',
      cell: (teacher) => (
        <NameCell
          id={teacher.teacherId}
          name={teacher.name}
          detail={
            <>
              <p>{teacher.steamxId}</p>
              {teacher.accountStatus === 'INACTIVE' && (
                <Badge variant="warning">Inactive: can&apos;t sign in</Badge>
              )}
            </>
          }
        />
      ),
    },
    {
      key: 'assigned',
      header: 'Assigned',
      width: '1fr',
      mobileLabel: true,
      cell: (teacher) => formatDate(teacher.assignedAt, 'en-GB'),
    },
    {
      key: 'actions',
      header: '',
      width: 'auto',
      className: '@3xl:justify-self-end',
      cell: (teacher) => (
        <Button
          type="button"
          size="sm"
          variant="dangerOutline"
          disabled={pending}
          aria-label={`Remove ${teacher.name}`}
          onClick={() => {
            onRemove(teacher.teacherId);
          }}
        >
          {removingId === teacher.teacherId ? 'Removing…' : 'Remove'}
        </Button>
      ),
    },
  ];
}
