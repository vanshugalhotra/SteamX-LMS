import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { ListResults } from '@/components/list/ListResults';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect } from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { useActiveTeacherSearch } from '@/features/admin/users/queries';
import { useUrlListParams } from '@/lib/use-url-list-params';
import type { Delivery } from '@/features/deliveries/model/types';
import { DELIVERY_PEOPLE_PAGE_SIZE } from '@/features/deliveries/config/deliveries.config';
import { getDeliveryTeacherColumns } from '../config/delivery-teachers.config';
import {
  useAssignDeliveryTeacher,
  useDeliveryTeachers,
  useRemoveDeliveryTeacher,
} from '../queries';

export function DeliveryTeachersPanel({ delivery }: { delivery: Delivery }) {
  const [teacherId, setTeacherId] = useState('');
  const { page, setPage } = useUrlListParams();
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const teachers = useDeliveryTeachers({
    deliveryId: delivery.id,
    page,
    limit: DELIVERY_PEOPLE_PAGE_SIZE,
  });
  const assignTeacher = useAssignDeliveryTeacher();
  const removeTeacher = useRemoveDeliveryTeacher();
  const pending = assignTeacher.isPending || removeTeacher.isPending;

  const assign = async () => {
    if (!teacherId) return;
    setActionError(null);
    try {
      await assignTeacher.mutateAsync({ deliveryId: delivery.id, teacherId });
      setTeacherId('');
      toast.success('Teacher assigned');
    } catch (error) {
      setActionError({ error });
    }
  };

  const remove = async (id: string) => {
    setActionError(null);
    try {
      await removeTeacher.mutateAsync({ deliveryId: delivery.id, teacherId: id });
      toast.success('Teacher removed');
    } catch (error) {
      setActionError({ error });
    } finally {
      setRemoving(null);
    }
  };

  const columns = getDeliveryTeacherColumns(
    (id) => {
      const row = teachers.data?.items.find((item) => item.teacherId === id);
      if (row) setRemoving({ id, name: row.name });
    },
    pending,
    removeTeacher.isPending ? removeTeacher.variables.teacherId : null,
  );
  const isOnlyActiveTeacher =
    delivery.activeTeachers.length === 1 && delivery.activeTeachers[0].id === removing?.id;

  return (
    <div className="space-y-6">
      <section aria-labelledby="add-teacher-title" className={cardClass}>
        <h2 id="add-teacher-title" className="text-base font-semibold">
          Add a teacher
        </h2>
        {delivery.status === 'ACTIVE' ? (
          <>
            <p className="mt-0.5 text-sm text-neutral-600">
              Teachers release lessons, set assignments and grade work. A delivery can have several.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <div className="min-w-0 flex-1">
                <AsyncSelect
                  aria-label="Search active teachers"
                  value={teacherId}
                  onChange={setTeacherId}
                  useSearch={useActiveTeacherSearch}
                  searchContext={delivery.schoolId}
                  excludeValues={teachers.data?.items.map((teacher) => teacher.teacherId) ?? []}
                  placeholder="Search teachers by name or STEAMX ID"
                  emptyText="No other active teacher found."
                  disabled={pending}
                />
              </div>
              <Button type="button" disabled={!teacherId || pending} onClick={() => void assign()}>
                {assignTeacher.isPending ? 'Assigning…' : 'Assign teacher'}
              </Button>
            </div>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-neutral-600">
            Inactive deliveries can&apos;t take new teachers.
          </p>
        )}
      </section>

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Assigned teachers" className="space-y-4">
        <h2 className="text-base font-semibold">
          Assigned teachers{teachers.data ? ` (${String(teachers.data.total)})` : ''}
        </h2>
        <ListResults data={teachers.data} isRefreshing={false} onPageChange={setPage}>
          <DataTable
            columns={columns}
            rows={teachers.data?.items}
            getRowId={(teacher) => teacher.id}
            isPending={teachers.isPending}
            isError={teachers.isError}
            onRetry={() => void teachers.refetch()}
            emptyMessage={
              <EmptyState
                icon={UserRound}
                title="No teacher yet"
                description="Assign one, so lessons can be released and work graded."
              />
            }
            error={teachers.error}
            loadingLabel="Loading teachers"
          />
        </ListResults>
      </section>
      <ConfirmDialog
        open={removing !== null}
        tone="danger"
        title={`Remove ${removing?.name ?? 'this teacher'} from ${delivery.displayName}?`}
        description="They lose access to this delivery. Submissions and grades stay. You can assign them again later."
        confirmLabel="Remove teacher"
        pending={removeTeacher.isPending}
        pendingLabel="Removing…"
        onConfirm={() => {
          if (removing) void remove(removing.id);
        }}
        onCancel={() => {
          setRemoving(null);
        }}
      >
        {isOnlyActiveTeacher && (
          <Alert variant="warning">
            This is the only active teacher. No teacher can release lessons or grade work here until
            you assign another.
          </Alert>
        )}
      </ConfirmDialog>
    </div>
  );
}
