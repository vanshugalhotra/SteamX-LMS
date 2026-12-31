import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import type { AsyncOption } from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { EnrollStudentsCard } from '@/features/deliveries/components/EnrollStudentsCard';
import {
  describeEnrollmentCounts,
  describeEnrollmentFailure,
} from '@/features/deliveries/model/enrollment-messages';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import type { Delivery } from '../model/types';
import { getDeliveryEnrollmentBlockReason } from '../model/rules';
import {
  DELIVERY_ASSIGNMENTS_PAGE_SIZE,
  MAX_DELIVERY_ENROLLMENT_BATCH_SIZE,
} from '../config/deliveries.config';
import {
  DELIVERY_ENROLLMENT_EMPTY_TEXT,
  DELIVERY_ENROLLMENT_STATUS_FILTERS,
  getDeliveryEnrollmentColumns,
} from '../config/delivery-students.config';
import {
  useDeliveryEnrollments,
  useEnrollDeliveryStudents,
  useRemoveDeliveryStudent,
} from '../queries';
import { useEnrollmentStatusTabs } from '../use-enrollment-status-tabs';
import { AddClassDialog } from './AddClassDialog';

export function DeliveryStudentsPanel({ delivery }: { delivery: Delivery }) {
  const [selectedStudents, setSelectedStudents] = useState<AsyncOption[]>([]);
  const [actionError, setActionError] = useState<ActionFailure | null>(null);
  const [addingClass, setAddingClass] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', DELIVERY_ENROLLMENT_STATUS_FILTERS);
  const tabs = useEnrollmentStatusTabs(delivery.id, status);
  const enrollments = useDeliveryEnrollments({
    deliveryId: delivery.id,
    page: list.page,
    limit: DELIVERY_ASSIGNMENTS_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
  });
  const enrollStudents = useEnrollDeliveryStudents();
  const removeStudent = useRemoveDeliveryStudent();
  const pending = enrollStudents.isPending || removeStudent.isPending;
  const blockReason = getDeliveryEnrollmentBlockReason(delivery);
  const enrollLocked = blockReason !== null;

  const enroll = async () => {
    if (
      selectedStudents.length === 0 ||
      selectedStudents.length > MAX_DELIVERY_ENROLLMENT_BATCH_SIZE ||
      pending ||
      enrollLocked
    ) {
      return;
    }
    setActionError(null);
    try {
      const counts = await enrollStudents.mutateAsync({
        deliveryId: delivery.id,
        body: { studentIds: selectedStudents.map((student) => student.value) },
      });
      setSelectedStudents([]);
      toast.success(describeEnrollmentCounts(counts));
    } catch (error) {
      setActionError(describeEnrollmentFailure(error, selectedStudents));
    }
  };

  const remove = async (id: string) => {
    setActionError(null);
    try {
      await removeStudent.mutateAsync({ deliveryId: delivery.id, studentId: id });
      toast.success('Student removed');
    } catch (error) {
      setActionError({ error });
    } finally {
      setRemoving(null);
    }
  };

  const reactivate = async (id: string) => {
    const name = enrollments.data?.items.find((item) => item.studentId === id)?.name ?? 'Student';
    if (enrollLocked) return;
    setActionError(null);
    try {
      await enrollStudents.mutateAsync({ deliveryId: delivery.id, body: { studentIds: [id] } });
      toast.success(`${name} is enrolled again`);
    } catch (error) {
      setActionError({ error });
    }
  };

  const columns = getDeliveryEnrollmentColumns(
    (id) => {
      const row = enrollments.data?.items.find((item) => item.studentId === id);
      if (row) setRemoving({ id, name: row.name });
    },
    (id) => void reactivate(id),
    pending,
    removeStudent.isPending ? removeStudent.variables.studentId : null,
    enrollStudents.isPending ? enrollStudents.variables.body.studentIds[0] : null,
    enrollLocked,
  );
  return (
    <div className="space-y-6">
      <UnsavedChangesGuard
        when={selectedStudents.length > 0 && !pending}
        title="Leave without enrolling?"
        description="The students you picked are not enrolled yet."
        confirmLabel="Leave"
        cancelLabel="Stay"
      />
      {blockReason && <Alert variant="warning">{blockReason}</Alert>}

      <EnrollStudentsCard
        deliveryId={delivery.id}
        description="Pick students one by one, or add a whole class. They see only the lessons a teacher has released."
        selected={selectedStudents}
        onSelectedChange={(students) => {
          setSelectedStudents(students);
          setActionError(null);
        }}
        onEnroll={() => void enroll()}
        onAddClass={() => {
          setAddingClass(true);
        }}
        isEnrolling={enrollStudents.isPending}
        pending={pending}
        locked={enrollLocked}
      />

      {actionError && <ActionError failure={actionError} />}

      <section aria-label="Students in this delivery" className="space-y-4">
        <h2 className="text-base font-semibold">Students in this delivery</h2>
        <FilterBar
          tabs={
            <ListToolbar
              variant="tabs"
              filters={tabs}
              filter={status}
              onFilterChange={(next) => {
                setStatus(next);
                setActionError(null);
              }}
              filterLabel="Filter by enrollment status"
            />
          }
        >
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            label="Search students in this delivery"
            placeholder="Search by name or SteamX ID"
            maxLength={LIST_SEARCH_MAX_LENGTH}
            className="min-w-60"
          />
        </FilterBar>
        <ListResults data={enrollments.data} isRefreshing={false} onPageChange={list.setPage}>
          <DataTable
            columns={columns}
            rows={enrollments.data?.items}
            getRowId={(enrollment) => enrollment.id}
            isPending={enrollments.isPending}
            isError={enrollments.isError}
            onRetry={() => void enrollments.refetch()}
            emptyMessage={
              list.q ? (
                <ListEmptyState
                  icon={GraduationCap}
                  plural="students"
                  description=""
                  hasFilters
                  onClearFilters={() => {
                    list.setSearch('');
                  }}
                />
              ) : (
                <EmptyState
                  icon={GraduationCap}
                  plain={status !== 'ACTIVE'}
                  title={DELIVERY_ENROLLMENT_EMPTY_TEXT[status]}
                />
              )
            }
            error={enrollments.error}
            loadingLabel="Loading students"
          />
        </ListResults>
      </section>
      {addingClass && (
        <AddClassDialog
          delivery={delivery}
          onClose={() => {
            setAddingClass(false);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        tone="danger"
        title={`Remove ${removing?.name ?? 'this student'} from ${delivery.displayName}?`}
        description="They lose access to this delivery. Their submitted work is kept, and you can re-enroll them later."
        confirmLabel="Remove student"
        pending={removeStudent.isPending}
        pendingLabel="Removing…"
        onConfirm={() => {
          if (removing) void remove(removing.id);
        }}
        onCancel={() => {
          setRemoving(null);
        }}
      />
    </div>
  );
}
